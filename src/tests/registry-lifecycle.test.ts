import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, type AppDb } from '@/db';
import { setupTestD1Db } from './helpers/d1-test-db';
import { MockRegistryDriver, setTestRegistryDriver } from '@/core/drivers/registry';
import { setTestMailDriver, type MailMessage } from '@/core/drivers/mail';
import { runInitialSetup } from '@/services/setup';
import { completeOAuthSignIn, OAuthSignInError } from '@/core/auth/oauth';
import { createSessionForUser, getUserBySessionToken } from '@/core/auth/session';
import {
  checkDomainAvailability,
  registerUserDomain,
  renewUserDomain,
  updateUserDomainNs,
  updateUserDomainWhois
} from '@/services/domains';
import { banUserCascade, unbanUser } from '@/services/users';
import { setSetting } from '@/services/settings';
import { createOAuthProvider, updateOAuthProvider } from '@/services/oauth-providers';
import {
  confirmEmailVerification,
  hasOAuthBinding,
  startPendingEmailVerification,
  submitVerificationEmail
} from '@/core/auth/oauth';

describe('Full Registry Lifecycle Integration', () => {
  let mockDriver: MockRegistryDriver;
  let sentMails: MailMessage[];
  let db: AppDb;

  beforeEach(() => {
    db = setupTestD1Db().db;

    mockDriver = new MockRegistryDriver();
    setTestRegistryDriver(mockDriver);

    sentMails = [];
    setTestMailDriver({
      name: 'test-capture',
      async send(msg) {
        sentMails.push(msg);
        return { status: 'sent', messageId: `test-${sentMails.length}` };
      }
    });
  });

  afterEach(() => {
    setTestRegistryDriver(null);
    setTestMailDriver(null);
    resetDbForTests();
  });

  async function seedSetup() {
    const setupRes = await runInitialSetup({
      adminName: 'Root Admin',
      adminEmail: 'admin@registry.test',
      adminPassword: 'SuperStrongPassword123',
      brandName: 'OpenPFS',
      copyrightName: '© OpenPFS',
      pfsApiBaseUrl: 'mock://local',
      pfsApiToken: 'mbt_mock_token_123456',
      initialUserQuota: 2,
      inviteEnabled: true,
      inviteOnlyMode: false,
      inviteRewardQuota: 1,
      telegramUrl: 'https://t.me/openpfs',
      forumUrl: 'https://forum.openpfs.test',
      homepageUrl: 'https://openpfs.test',
      suffixes: [
        {
          upstreamSuffixId: mockDriver.suffixes[0].id,
          suffix: mockDriver.suffixes[0].suffix,
          suffixUnicode: mockDriver.suffixes[0].suffixUnicode,
          source: 'byos',
          enabled: true,
          maxPerUser: 2,
          minLabelLength: 1,
          maxLabelLength: 63,
          externalNsForbidden: false,
          dnssecAvailable: false
        }
      ]
    });

    const suffix = (await db.select().from(schema.suffixes).get())!;
    return { adminId: setupRes.adminId, suffix };
  }

  it('prevents running initial setup twice', async () => {
    await seedSetup();
    await expect(seedSetup()).rejects.toThrow(/already been completed/i);
  });

  it('handles OAuth invite-only mode, referral rewards, registration, NS/WHOIS updates, renewal window, and cascading user ban', async () => {
    const { adminId, suffix } = await seedSetup();

    // 1. User A signs in via GitHub OAuth -> gets initial quota 2
    const { user: userA } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-1001',
        email: 'alice@example.com',
        name: 'Alice',
        avatarUrl: null,
        username: 'alice'
      },
      ipAddress: '203.0.113.10'
    });
    expect(userA.domainQuota).toBe(2);
    expect(sentMails.some((m) => m.template === 'welcome' && m.to === 'alice@example.com')).toBe(
      true
    );

    // 2. Enable invite-only mode -> User B without invite code is rejected
    await setSetting('invite.onlyMode', 'true');
    await expect(
      completeOAuthSignIn({
        profile: {
          provider: 'google',
          providerAccountId: 'g-2002',
          email: 'bob@example.com',
          name: 'Bob',
          avatarUrl: null,
          username: null
        }
      })
    ).rejects.toThrow(OAuthSignInError);

    // 3. User B signs in with Alice's invite code -> both get +1 quota (Alice=3, Bob=3)
    const { user: userB } = await completeOAuthSignIn({
      profile: {
        provider: 'google',
        providerAccountId: 'g-2002',
        email: 'bob@example.com',
        name: 'Bob',
        avatarUrl: null,
        username: null
      },
      inviteCode: userA.inviteCode
    });
    expect(userB.domainQuota).toBe(3);
    const refreshedAlice = (await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userA.id))
      .get())!;
    expect(refreshedAlice.domainQuota).toBe(3);
    expect(sentMails.some((m) => m.template === 'referral_reward_inviter')).toBe(true);
    expect(sentMails.some((m) => m.template === 'referral_reward_invitee')).toBe(true);

    // 4. Availability check (available & reserved)
    const avail = await checkDomainAvailability(suffix.id, 'myblog');
    expect(avail.available).toBe(true);
    const reserved = await checkDomainAvailability(suffix.id, 'admin');
    expect(reserved.available).toBe(false);
    expect(reserved.reason).toBe('reserved');

    // 5. Register domain for 2 years with new WHOIS Holder & custom NS
    const registered = await registerUserDomain({
      user: refreshedAlice,
      suffixId: suffix.id,
      label: 'myblog',
      years: 2,
      nameservers: ['ns1.desec.io', 'ns2.desec.org'],
      whois: {
        label: 'Primary',
        contact: {
          firstName: 'Alice',
          lastName: 'Smith',
          email: 'alice@example.com',
          country: 'US',
          province: 'California',
          city: 'San Francisco',
          phone: '+14155551234'
        }
      }
    });
    expect(registered.fqdn).toBe('myblog.free.example.org');
    expect(registered.renewable).toBe(false); // 2 years > 12 months
    expect(registered.whois?.handle).toMatch(/-PFS$/);
    expect(sentMails.some((m) => m.template === 'domain_registered')).toBe(true);

    // 6. Attempt early renewal (2 years remaining) -> MUST fail
    await expect(
      renewUserDomain({ user: refreshedAlice, domainId: registered.id })
    ).rejects.toThrow(/less than 12 months/i);

    // 7. Fast-forward expiresAt to 6 months from now -> renewal MUST succeed (+12 months)
    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
    await db
      .update(schema.domains)
      .set({ expiresAt: sixMonthsFromNow })
      .where(eq(schema.domains.id, registered.id))
      .run();

    const renewed = await renewUserDomain({
      user: refreshedAlice,
      domainId: registered.id
    });
    expect(new Date(renewed.expiresAt).getTime()).toBeGreaterThan(
      sixMonthsFromNow.getTime() + 300 * 86_400_000
    );
    expect(sentMails.some((m) => m.template === 'domain_renewed')).toBe(true);

    // 8. Update Nameservers & WHOIS Holder info
    const nsUpdated = await updateUserDomainNs({
      user: refreshedAlice,
      domainId: registered.id,
      nameservers: ['kiki.bunny.net', 'coco.bunny.net']
    });
    expect(nsUpdated.nameservers).toEqual(['kiki.bunny.net', 'coco.bunny.net']);

    const whoisUpdated = await updateUserDomainWhois({
      user: refreshedAlice,
      domainId: registered.id,
      contact: {
        firstName: 'Alice',
        lastName: 'Updated',
        email: 'alice.new@example.com',
        country: 'US',
        province: 'New York',
        city: 'NYC'
      }
    });
    expect(whoisUpdated.whois?.lastName).toBe('Updated');
    expect(whoisUpdated.whois?.email).toBe('alice.new@example.com');

    // 9. Enforce per-suffix maxPerUser=2
    await registerUserDomain({
      user: refreshedAlice,
      suffixId: suffix.id,
      label: 'secondsite',
      years: 1,
      nameservers: ['a.ns.fs5.net', 'b.ns.fs5.net'],
      whois: { contactId: registered.whois!.id }
    });
    await expect(
      registerUserDomain({
        user: refreshedAlice,
        suffixId: suffix.id,
        label: 'thirdsite',
        years: 1,
        nameservers: ['a.ns.fs5.net', 'b.ns.fs5.net'],
        whois: { contactId: registered.whois!.id }
      })
    ).rejects.toThrow(/Per-suffix limit reached/i);

    // 10. Create active session for Alice, then Ban Alice -> session revoked + login blocked + domains suspended
    const { token } = await createSessionForUser({ userId: refreshedAlice.id });
    expect((await getUserBySessionToken(token))?.id).toBe(refreshedAlice.id);

    const banResult = await banUserCascade({
      actorUserId: adminId,
      targetUserId: refreshedAlice.id,
      reason: 'Abuse'
    });
    expect(banResult.suspendedDomainsCount).toBe(2);
    expect(await getUserBySessionToken(token)).toBeNull();

    await expect(
      completeOAuthSignIn({
        profile: {
          provider: 'github',
          providerAccountId: 'gh-1001',
          email: 'alice@example.com',
          name: 'Alice',
          avatarUrl: null,
          username: 'alice'
        }
      })
    ).rejects.toThrow(/banned/i);

    const aliceDomainsAfterBan = await db
      .select()
      .from(schema.domains)
      .where(eq(schema.domains.userId, refreshedAlice.id))
      .all();
    expect(aliceDomainsAfterBan.every((d) => d.status === 'suspended')).toBe(true);

    // 11. Unban Alice -> restores ban-suspended domains
    const unbanRes = await unbanUser({
      actorUserId: adminId,
      targetUserId: refreshedAlice.id
    });
    expect(unbanRes.restoredDomainsCount).toBe(2);
    const aliceDomainsAfterUnban = await db
      .select()
      .from(schema.domains)
      .where(eq(schema.domains.userId, refreshedAlice.id))
      .all();
    expect(aliceDomainsAfterUnban.every((d) => d.status === 'active')).toBe(true);
  });

  it('supports OAuth channels that do not pass an email address (LinuxSB-style)', async () => {
    await seedSetup();

    const { user } = await completeOAuthSignIn({
      profile: {
        provider: 'linuxsb',
        providerAccountId: 'lsb-9001',
        email: '',
        name: 'SB User',
        avatarUrl: null,
        username: 'lsbuser'
      }
    });

    // Deterministic placeholder email derived from the stable subject ID
    expect(user.email).toBe('lsb-9001@linuxsb.oauth');

    // Outbound mail to placeholder addresses must be skipped, not attempted
    expect(sentMails.some((m) => m.to === user.email)).toBe(false);

    // Signing in again via the same channel reuses the existing account (no duplicates)
    const again = await completeOAuthSignIn({
      profile: {
        provider: 'linuxsb',
        providerAccountId: 'lsb-9001',
        email: '',
        name: 'SB User',
        avatarUrl: null,
        username: 'lsbuser'
      }
    });
    expect(again.isNewUser).toBe(false);
    expect(again.user.id).toBe(user.id);
  });

  it('requires email verification before completing OAuth registration (new mechanism)', async () => {
    await seedSetup();

    // 1. No-email OAuth identity starts a pending verification
    const pendingId = await startPendingEmailVerification({
      profile: {
        provider: 'linuxsb',
        providerAccountId: 'lsb-555',
        email: '',
        name: 'SB One',
        avatarUrl: null,
        username: 'sbone'
      },
      providerName: 'LinuxSB',
      inviterId: null,
      locale: 'en'
    });

    // 2. User submits their own email -> 6-digit code is mailed to it
    const submit = await submitVerificationEmail(pendingId, 'SB-One@Example.com ');
    expect(submit.ok).toBe(true);
    const codeMail = sentMails.find(
      (m) => m.template === 'email_verification' && m.to === 'sb-one@example.com'
    );
    expect(codeMail).toBeTruthy();
    const code = (codeMail!.text.match(/\b\d{6}\b/) || [])[0];
    expect(code).toBeTruthy();

    // 3. Wrong code is rejected and counts an attempt
    const wrong = await confirmEmailVerification(
      pendingId,
      code === '999999' ? '111111' : '999999'
    );
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.reason).toBe('invalid_code');

    // 4. Correct code -> account created with the verified email (NOT the OAuth email)
    const result = await confirmEmailVerification(pendingId, code!, { ipAddress: '203.0.113.9' });
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    expect(result.isNewUser).toBe(true);
    expect(result.user.email).toBe('sb-one@example.com');
    expect(result.user.domainQuota).toBe(2); // initial quota, no invite, no channel bonus
    expect(result.rewards?.initialQuota).toBe(2);
    expect(sentMails.some((m) => m.template === 'welcome' && m.to === 'sb-one@example.com')).toBe(
      true
    );

    // 5. The OAuth binding now exists for the identity (login no longer requires email)
    const binding = await db
      .select()
      .from(schema.oauthAccounts)
      .where(
        and(
          eq(schema.oauthAccounts.provider, 'linuxsb'),
          eq(schema.oauthAccounts.providerAccountId, 'lsb-555')
        )
      )
      .get();
    expect(binding?.userId).toBe(result.user.id);
    expect(await hasOAuthBinding('linuxsb', 'lsb-555')).toBe(true);

    // 6. Verified email can belong to an EXISTING user -> OAuth identity binds to them
    const { user: alice } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-bind-1',
        email: 'alice-bind@example.com',
        name: 'Alice Bind',
        avatarUrl: null,
        username: 'alicebind'
      }
    });
    const pending2 = await startPendingEmailVerification({
      profile: {
        provider: 'linuxsb',
        providerAccountId: 'lsb-666',
        email: '',
        name: 'SB Two',
        avatarUrl: null,
        username: 'sbtwo'
      }
    });
    await submitVerificationEmail(pending2, alice.email);
    const codeMail2 = sentMails.find(
      (m) => m.template === 'email_verification' && m.to === alice.email
    );
    const code2 = (codeMail2!.text.match(/\b\d{6}\b/) || []).slice(-1)[0];
    const bound = await confirmEmailVerification(pending2, code2!, {});
    if (!bound.ok) throw new Error(`expected ok, got ${bound.reason}`);
    expect(bound.isNewUser).toBe(false);
    expect(bound.user.id).toBe(alice.id);
    const binding2 = await db
      .select()
      .from(schema.oauthAccounts)
      .where(
        and(
          eq(schema.oauthAccounts.provider, 'linuxsb'),
          eq(schema.oauthAccounts.providerAccountId, 'lsb-666')
        )
      )
      .get();
    expect(binding2?.userId).toBe(alice.id);
  });

  it('grants OAuth channel signup bonus quota on top of the invite reward (0 disables it)', async () => {
    await seedSetup();

    await createOAuthProvider({
      slug: 'bonusidp',
      name: 'BonusIdP',
      kind: 'oidc',
      issuerUrl: 'https://idp.example.test',
      authorizationUrl: 'https://idp.example.test/authorize',
      tokenUrl: 'https://idp.example.test/token',
      userInfoUrl: 'https://idp.example.test/userinfo',
      clientId: 'bonus_client',
      clientSecret: 'bonus_secret',
      enabled: true,
      signupBonusQuota: 5
    });

    // 1. Register via the bonus channel WITHOUT invite: initial 2 + channel bonus 5 = 7
    const { user: userA } = await completeOAuthSignIn({
      profile: {
        provider: 'bonusidp',
        providerAccountId: 'b-1001',
        email: 'bonus-alice@example.com',
        name: 'Bonus Alice',
        avatarUrl: null,
        username: 'bonusalice'
      }
    });
    expect(userA.domainQuota).toBe(7);

    // 2. Register via the bonus channel WITH invite: initial 2 + invite 1 + channel bonus 5 = 8
    const { user: userB } = await completeOAuthSignIn({
      profile: {
        provider: 'bonusidp',
        providerAccountId: 'b-2002',
        email: 'bonus-bob@example.com',
        name: 'Bonus Bob',
        avatarUrl: null,
        username: 'bonusbob'
      },
      inviteCode: userA.inviteCode
    });
    expect(userB.domainQuota).toBe(8);

    // 3. Existing user signs in again via the same channel -> bonus NOT granted twice
    const again = await completeOAuthSignIn({
      profile: {
        provider: 'bonusidp',
        providerAccountId: 'b-1001',
        email: 'bonus-alice@example.com',
        name: 'Bonus Alice',
        avatarUrl: null,
        username: 'bonusalice'
      }
    });
    expect(again.isNewUser).toBe(false);
    // 7 (initial 2 + signup bonus 5) + 1 inviter reward from inviting Bob in step 2
    expect(again.user.domainQuota).toBe(8);

    // 4. Channel via a provider with bonus 0 (default) -> no extra quota
    const { user: userC } = await completeOAuthSignIn({
      profile: {
        provider: 'plainidp',
        providerAccountId: 'p-3003',
        email: 'plain-carol@example.com',
        name: 'Plain Carol',
        avatarUrl: null,
        username: 'plaincarol'
      }
    });
    expect(userC.domainQuota).toBe(2);

    // 5. Admin sets the channel bonus back to 0 -> new registrations get no bonus
    const providerRow = (await db
      .select()
      .from(schema.oauthProviders)
      .where(eq(schema.oauthProviders.slug, 'bonusidp'))
      .get())!;
    await updateOAuthProvider(providerRow.id, { signupBonusQuota: 0 });

    const { user: userD } = await completeOAuthSignIn({
      profile: {
        provider: 'bonusidp',
        providerAccountId: 'b-4004',
        email: 'bonus-dave@example.com',
        name: 'Bonus Dave',
        avatarUrl: null,
        username: 'bonusdave'
      }
    });
    expect(userD.domainQuota).toBe(2);
  });
});
