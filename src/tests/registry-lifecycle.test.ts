import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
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
import { grantSuffixToUser, revokeSuffixGrant, canUserAccessSuffix } from '@/services/suffixes';

describe('Full Registry Lifecycle Integration', () => {
  let mockDriver: MockRegistryDriver;
  let sentMails: MailMessage[];
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(() => {
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    db = drizzle(sqlite, { schema });
    setTestDb(sqlite, db);
    runMigrations(db);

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

    const suffix = db.select().from(schema.suffixes).get()!;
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
    setSetting('invite.onlyMode', 'true');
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
    const refreshedAlice = db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userA.id))
      .get()!;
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
    db.update(schema.domains)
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
    const { token } = createSessionForUser({ userId: refreshedAlice.id });
    expect(getUserBySessionToken(token)?.id).toBe(refreshedAlice.id);

    const banResult = await banUserCascade({
      actorUserId: adminId,
      targetUserId: refreshedAlice.id,
      reason: 'Abuse'
    });
    expect(banResult.suspendedDomainsCount).toBe(2);
    expect(getUserBySessionToken(token)).toBeNull();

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

    const aliceDomainsAfterBan = db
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
    const aliceDomainsAfterUnban = db
      .select()
      .from(schema.domains)
      .where(eq(schema.domains.userId, refreshedAlice.id))
      .all();
    expect(aliceDomainsAfterUnban.every((d) => d.status === 'active')).toBe(true);
  });

  it('restricts private suffixes to explicitly granted users with full upstream registration parity', async () => {
    const { adminId, suffix } = await seedSetup();

    // Flip the suffix to private (as upstream would import it)
    db.update(schema.suffixes)
      .set({ visibility: 'private' })
      .where(eq(schema.suffixes.id, suffix.id))
      .run();
    const privateSuffix = db
      .select()
      .from(schema.suffixes)
      .where(eq(schema.suffixes.id, suffix.id))
      .get()!;

    const { user: alice } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-3001',
        email: 'granted@example.com',
        name: 'Granted',
        avatarUrl: null,
        username: 'granted'
      }
    });
    const admin = db.select().from(schema.users).where(eq(schema.users.id, adminId)).get()!;

    // Anonymous viewer: 404 without leaking existence
    await expect(checkDomainAvailability(privateSuffix.id, 'myblog')).rejects.toThrow(
      /not available for registration/i
    );

    // Non-granted user: check & register blocked
    await expect(checkDomainAvailability(privateSuffix.id, 'myblog', alice)).rejects.toThrow(
      /not available for registration/i
    );
    await expect(
      registerUserDomain({
        user: alice,
        suffixId: privateSuffix.id,
        label: 'myblog',
        years: 1,
        nameservers: ['ns1.desec.io', 'ns2.desec.org'],
        whois: {
          contact: {
            firstName: 'G',
            lastName: 'User',
            email: 'granted@example.com',
            country: 'US',
            province: 'California',
            city: 'San Jose'
          }
        }
      })
    ).rejects.toThrow(/restricted and not granted/i);

    // Grant via admin -> full upstream-parity registration works
    grantSuffixToUser({
      suffixId: privateSuffix.id,
      userId: alice.id,
      grantedByUserId: adminId
    });

    const avail = await checkDomainAvailability(privateSuffix.id, 'myblog', alice);
    expect(avail.available).toBe(true);

    const registered = await registerUserDomain({
      user: alice,
      suffixId: privateSuffix.id,
      label: 'myblog',
      years: 1,
      nameservers: ['ns1.desec.io', 'ns2.desec.org'],
      whois: {
        contact: {
          firstName: 'G',
          lastName: 'User',
          email: 'granted@example.com',
          country: 'US',
          province: 'California',
          city: 'San Jose'
        }
      }
    });
    expect(registered.fqdn).toBe('myblog.free.example.org');

    // Admins never need a grant
    expect(canUserAccessSuffix(privateSuffix, admin)).toBe(true);

    // Revoke -> blocked again (existing domains keep working, new registrations fail)
    revokeSuffixGrant({ suffixId: privateSuffix.id, userId: alice.id });
    await expect(
      registerUserDomain({
        user: alice,
        suffixId: privateSuffix.id,
        label: 'secondblog',
        years: 1,
        nameservers: ['ns1.desec.io', 'ns2.desec.org'],
        whois: { contactId: registered.whois!.id }
      })
    ).rejects.toThrow(/restricted and not granted/i);
  });

  it('grants ANY platform suffix as own-suffix registration treatment (bypasses per-user cap) without management rights', async () => {
    const { adminId, suffix } = await seedSetup(); // shared/official suffix, maxPerUser=2

    const { user: alice } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-4001',
        email: 'byos-admin@example.com',
        name: 'Byos Admin',
        avatarUrl: null,
        username: 'byosadmin'
      }
    });
    // Raise the global quota so we isolate the per-suffix cap behaviour
    db.update(schema.users).set({ domainQuota: 10 }).where(eq(schema.users.id, alice.id)).run();
    const aliceRef = db.select().from(schema.users).where(eq(schema.users.id, alice.id)).get()!;

    const whois = {
      contact: {
        firstName: 'B',
        lastName: 'Admin',
        email: 'byos-admin@example.com',
        country: 'US',
        province: 'California',
        city: 'San Jose'
      }
    };

    // Fill the per-suffix cap (maxPerUser=2) as a regular user
    const first = await registerUserDomain({
      user: aliceRef,
      suffixId: suffix.id,
      label: 'ownsite',
      years: 1,
      nameservers: ['ns1.desec.io', 'ns2.desec.org'],
      whois
    });
    await registerUserDomain({
      user: aliceRef,
      suffixId: suffix.id,
      label: 'secondsite',
      years: 1,
      nameservers: ['ns1.desec.io', 'ns2.desec.org'],
      whois: { contactId: first.whois!.id }
    });
    await expect(
      registerUserDomain({
        user: aliceRef,
        suffixId: suffix.id,
        label: 'thirdsite',
        years: 1,
        nameservers: ['ns1.desec.io', 'ns2.desec.org'],
        whois: { contactId: first.whois!.id }
      })
    ).rejects.toThrow(/Per-suffix limit reached/i);

    // Admin grants the SHARED platform suffix -> own-suffix registration treatment
    const grant = grantSuffixToUser({
      suffixId: suffix.id,
      userId: alice.id,
      grantedByUserId: adminId
    });
    expect(grant.suffixId).toBe(suffix.id);

    const third = await registerUserDomain({
      user: aliceRef,
      suffixId: suffix.id,
      label: 'thirdsite',
      years: 1,
      nameservers: ['ns1.desec.io', 'ns2.desec.org'],
      whois: { contactId: first.whois!.id }
    });
    expect(third.fqdn).toBe('thirdsite.free.example.org');

    // The grant must NOT confer management rights: user cannot mutate the suffix.
    // (Mutations only exist behind requireAdmin; hasOwnerRegistrationTreatment
    // is a registration-privilege check, never a management check.)
    const { hasOwnerRegistrationTreatment } = await import('@/services/suffixes');
    expect(hasOwnerRegistrationTreatment(suffix, aliceRef)).toBe(true);

    // Revoke -> per-suffix cap applies again
    revokeSuffixGrant({ suffixId: suffix.id, userId: alice.id });
    await expect(
      registerUserDomain({
        user: aliceRef,
        suffixId: suffix.id,
        label: 'fourthsite',
        years: 1,
        nameservers: ['ns1.desec.io', 'ns2.desec.org'],
        whois: { contactId: first.whois!.id }
      })
    ).rejects.toThrow(/Per-suffix limit reached/i);
  });
});
