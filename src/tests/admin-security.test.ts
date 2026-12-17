import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDb, resetDbForTests } from '@/db';
import { oauthAccounts, users } from '@/db/schema';
import { setupTestD1Db } from './helpers/d1-test-db';
import {
  ADMIN_IP_LOCK_HOURS,
  ADMIN_IP_LOCK_MS,
  ADMIN_MAX_FAILED_ATTEMPTS,
  checkAdminIpLock,
  clearAdminIpLock,
  generateNumericCaptcha,
  hasAdminLinkedOAuth,
  recordAdminLoginFailure,
  verifyNumericCaptcha
} from '@/core/auth/admin-security';

describe('Admin login security (numeric captcha, 3-strike 72h IP ban, OAuth-only lockout)', () => {
  beforeEach(() => {
    setupTestD1Db();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it('generates and verifies 6-digit numeric SVG captcha bound to client IP and TTL', () => {
    const nowSec = 1_800_000_000;
    const ip = '203.0.113.42';
    const captcha = generateNumericCaptcha(ip, nowSec);

    expect(captcha.code).toMatch(/^\d{6}$/);
    expect(captcha.svgDataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(captcha.expiresAt).toBe(nowSec + 300);

    // Valid code + matching IP + within TTL
    expect(
      verifyNumericCaptcha({
        code: captcha.code,
        token: captcha.captchaToken,
        ip,
        nowSec: nowSec + 10
      })
    ).toBe(true);

    // Wrong code fails
    const wrongCode = captcha.code === '000000' ? '111111' : '000000';
    expect(
      verifyNumericCaptcha({
        code: wrongCode,
        token: captcha.captchaToken,
        ip,
        nowSec: nowSec + 10
      })
    ).toBe(false);

    // Different IP fails (token is IP-bound)
    expect(
      verifyNumericCaptcha({
        code: captcha.code,
        token: captcha.captchaToken,
        ip: '198.51.100.9',
        nowSec: nowSec + 10
      })
    ).toBe(false);

    // Expired token fails
    expect(
      verifyNumericCaptcha({
        code: captcha.code,
        token: captcha.captchaToken,
        ip,
        nowSec: nowSec + 301
      })
    ).toBe(false);
  });

  it('bans a real client IP for 72 hours after 3 consecutive failed attempts and clears cleanly', async () => {
    const ip = '198.51.100.77';
    const baseTime = new Date('2026-12-17T10:00:00.000Z');

    expect(ADMIN_MAX_FAILED_ATTEMPTS).toBe(3);
    expect(ADMIN_IP_LOCK_HOURS).toBe(72);

    const initial = await checkAdminIpLock(ip, baseTime);
    expect(initial.locked).toBe(false);
    expect(initial.failedCount).toBe(0);

    // Attempt 1
    const fail1 = await recordAdminLoginFailure(ip, baseTime);
    expect(fail1.failedCount).toBe(1);
    expect(fail1.locked).toBe(false);
    expect(fail1.remainingAttempts).toBe(2);

    // Attempt 2
    const fail2 = await recordAdminLoginFailure(ip, new Date(baseTime.getTime() + 1000));
    expect(fail2.failedCount).toBe(2);
    expect(fail2.locked).toBe(false);
    expect(fail2.remainingAttempts).toBe(1);

    // Attempt 3 -> locked for 72h
    const t3 = new Date(baseTime.getTime() + 2000);
    const fail3 = await recordAdminLoginFailure(ip, t3);
    expect(fail3.failedCount).toBe(3);
    expect(fail3.locked).toBe(true);
    expect(fail3.remainingAttempts).toBe(0);
    expect(fail3.lockedUntil).not.toBeNull();
    expect(fail3.lockedUntil!.getTime()).toBe(t3.getTime() + ADMIN_IP_LOCK_MS);

    // Check while locked (1 hour later)
    const duringLock = await checkAdminIpLock(ip, new Date(t3.getTime() + 3600 * 1000));
    expect(duringLock.locked).toBe(true);
    expect(duringLock.retryAfterSec).toBe(71 * 3600);

    // Check after 72h lock expires
    const afterExpiry = await checkAdminIpLock(
      ip,
      new Date(t3.getTime() + ADMIN_IP_LOCK_MS + 1000)
    );
    expect(afterExpiry.locked).toBe(false);
    expect(afterExpiry.failedCount).toBe(0);

    // Explicit clear removes lock record
    await clearAdminIpLock(ip);
    const cleared = await checkAdminIpLock(ip, new Date(t3.getTime() + 3600 * 1000));
    expect(cleared.locked).toBe(false);
    expect(cleared.failedCount).toBe(0);
  });

  it('disables admin password login once an administrator links an OAuth account', async () => {
    const db = getDb();
    const now = new Date();

    // Create an admin user without any linked OAuth account
    await db.insert(users).values({
      id: 'usr_admin_sec_test',
      email: 'admin@example.org',
      name: 'Admin',
      role: 'admin',
      domainQuota: 99,
      inviteCode: 'ADMINSEC',
      passwordHash: 'scrypt:dummy',
      locale: 'en',
      createdAt: now,
      updatedAt: now
    });

    expect(await hasAdminLinkedOAuth()).toBe(false);

    // Bind a GitHub OAuth account to the admin
    await db.insert(oauthAccounts).values({
      id: 'oa_admin_sec_test',
      userId: 'usr_admin_sec_test',
      provider: 'github',
      providerAccountId: 'gh_admin_1001',
      providerEmail: 'admin@example.org',
      providerUsername: 'admin-gh',
      createdAt: now
    });

    expect(await hasAdminLinkedOAuth()).toBe(true);
  });
});
