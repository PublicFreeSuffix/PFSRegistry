import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
import { MockRegistryDriver, setTestRegistryDriver } from '@/core/drivers/registry';
import { setTestMailDriver } from '@/core/drivers/mail';
import {
  checkGithubAccountAge,
  completeOAuthSignIn,
  isUserGithubVerificationSatisfied,
  linkAndVerifyGithubForUser,
  OAuthSignInError,
  signPendingGithubVerifyToken,
  verifyPendingGithubVerifyToken
} from '@/core/auth/oauth';
import { setSettings } from '@/services/settings';
import { runInitialSetup } from '@/services/setup';
import { registerUserDomain } from '@/services/domains';

describe('GitHub Developer Verification (Age Gate + Strict 1:1 Binding)', () => {
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let mockDriver: MockRegistryDriver;

  beforeEach(async () => {
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    db = drizzle(sqlite, { schema });
    setTestDb(sqlite, db);
    runMigrations(db);

    mockDriver = new MockRegistryDriver();
    setTestRegistryDriver(mockDriver);
    setTestMailDriver({
      name: 'noop',
      async send() {
        return { status: 'sent', messageId: 'm-1' };
      }
    });

    await runInitialSetup({
      adminName: 'Admin',
      adminEmail: 'admin@example.org',
      adminPassword: 'strongpassword123',
      brandName: 'TestReg',
      copyrightName: '© TestReg',
      pfsApiBaseUrl: 'mock://local',
      pfsApiToken: 'mbt_test_token_1234',
      initialUserQuota: 2,
      inviteEnabled: true,
      inviteOnlyMode: false,
      inviteRewardQuota: 1,
      telegramUrl: '',
      forumUrl: '',
      homepageUrl: '',
      suffixes: [
        {
          upstreamSuffixId: mockDriver.suffixes[0].id,
          suffix: mockDriver.suffixes[0].suffix,
          suffixUnicode: mockDriver.suffixes[0].suffixUnicode,
          source: 'byos',
          enabled: true,
          maxPerUser: null,
          minLabelLength: 1,
          maxLabelLength: 63,
          externalNsForbidden: false,
          dnssecAvailable: false
        }
      ]
    });

    setSettings({
      'auth.requireGithubVerify': true,
      'auth.githubMinAgeMonths': 6
    });
  });

  afterEach(() => {
    setTestRegistryDriver(null);
    setTestMailDriver(null);
    resetDbForTests();
  });

  it('validates account age and signed pending tokens accurately', () => {
    const now = new Date('2026-12-17T00:00:00Z');
    expect(checkGithubAccountAge('2026-01-01T00:00:00Z', 6, now).eligible).toBe(true);
    expect(checkGithubAccountAge('2026-10-01T00:00:00Z', 6, now).eligible).toBe(false);
    expect(checkGithubAccountAge(null, 6, now).eligible).toBe(false);
    expect(checkGithubAccountAge(null, 0, now).eligible).toBe(true);

    const token = signPendingGithubVerifyToken('user-123');
    expect(verifyPendingGithubVerifyToken(token)).toBe('user-123');
    expect(verifyPendingGithubVerifyToken(token + 'x')).toBeNull();
  });

  it('blocks young GitHub accounts on direct login and allows aged GitHub accounts immediately', async () => {
    const youngDate = new Date(Date.now() - 30 * 86_400_000).toISOString();
    await expect(
      completeOAuthSignIn({
        profile: {
          provider: 'github',
          providerAccountId: 'gh-young-1',
          email: 'young@example.org',
          name: 'Young Dev',
          avatarUrl: null,
          username: 'youngdev',
          createdAt: youngDate
        }
      })
    ).rejects.toMatchObject({ code: 'github_account_too_new' });

    const oldDate = new Date(Date.now() - 365 * 86_400_000).toISOString();
    const res = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-old-1',
        email: 'senior@example.org',
        name: 'Senior Dev',
        avatarUrl: null,
        username: 'seniordev',
        createdAt: oldDate
      }
    });
    expect(res.needsGithubVerification).toBe(false);
    expect(res.user.githubVerifiedAt).not.toBeNull();
    expect(res.user.githubAccountId).toBe('gh-old-1');
  });

  it('requires Google users to verify GitHub before registration and strictly enforces 1:1 GitHub binding', async () => {
    const oldDate = new Date(Date.now() - 400 * 86_400_000).toISOString();

    // User 1 signs in via Google -> needsGithubVerification = true, domain registration blocked
    const g1 = await completeOAuthSignIn({
      profile: {
        provider: 'google',
        providerAccountId: 'google-u1',
        email: 'g1@example.org',
        name: 'Google User 1',
        avatarUrl: null,
        username: null
      }
    });
    expect(g1.needsGithubVerification).toBe(true);
    expect(isUserGithubVerificationSatisfied(g1.user)).toBe(false);

    const suffix = db.select().from(schema.suffixes).get()!;
    await expect(
      registerUserDomain({
        user: g1.user,
        suffixId: suffix.id,
        label: 'blocked-test',
        years: 1,
        nameservers: ['ns1.example.com', 'ns2.example.com'],
        whois: {
          contact: {
            firstName: 'G',
            lastName: 'One',
            email: 'g1@example.org',
            country: 'US',
            province: 'CA',
            city: 'SF'
          }
        }
      })
    ).rejects.toMatchObject({ code: 'github_verification_required' });

    // User 1 completes supplementary GitHub verification
    const verifiedU1 = linkAndVerifyGithubForUser({
      userId: g1.user.id,
      profile: {
        provider: 'github',
        providerAccountId: 'gh-unique-999',
        email: 'gh999@example.org',
        name: 'GH 999',
        avatarUrl: null,
        username: 'gh999',
        createdAt: oldDate
      }
    });
    expect(isUserGithubVerificationSatisfied(verifiedU1)).toBe(true);
    expect(verifiedU1.githubAccountId).toBe('gh-unique-999');

    // User 2 signs in via Google and attempts to reuse the SAME GitHub account -> REJECTED (1:1)
    const g2 = await completeOAuthSignIn({
      profile: {
        provider: 'google',
        providerAccountId: 'google-u2',
        email: 'g2@example.org',
        name: 'Google User 2',
        avatarUrl: null,
        username: null
      }
    });

    expect(() =>
      linkAndVerifyGithubForUser({
        userId: g2.user.id,
        profile: {
          provider: 'github',
          providerAccountId: 'gh-unique-999',
          email: 'gh999@example.org',
          name: 'GH 999',
          avatarUrl: null,
          username: 'gh999',
          createdAt: oldDate
        }
      })
    ).toThrow(OAuthSignInError);

    try {
      linkAndVerifyGithubForUser({
        userId: g2.user.id,
        profile: {
          provider: 'github',
          providerAccountId: 'gh-unique-999',
          email: 'gh999@example.org',
          name: 'GH 999',
          avatarUrl: null,
          username: 'gh999',
          createdAt: oldDate
        }
      });
    } catch (err) {
      expect((err as OAuthSignInError).code).toBe('github_already_linked');
    }
  });
});
