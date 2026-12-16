import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
import {
  MockRegistryDriver,
  setTestRegistryDriver
} from '@/core/drivers/registry';
import {
  setTestMailDriver,
  type MailMessage
} from '@/core/drivers/mail';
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
});
