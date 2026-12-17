import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { verifyPassword } from '@/core/auth/password';
import { createSessionForUser, setSessionCookie } from '@/core/auth/session';
import {
  ADMIN_IP_LOCK_HOURS,
  checkAdminIpLock,
  clearAdminIpLock,
  hasAdminLinkedOAuth,
  recordAdminLoginFailure,
  verifyNumericCaptcha
} from '@/core/auth/admin-security';
import { ApiError, handleApiError } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';

export const dynamic = 'force-dynamic';

const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  captchaCode: z.string().trim().min(1, 'Verification code is required'),
  captchaToken: z.string().trim().min(1, 'Verification token is required')
});

export async function POST(req: Request) {
  try {
    // 1. Block password login completely once any admin has linked an OAuth account
    if (await hasAdminLinkedOAuth()) {
      throw new ApiError(
        'Administrator password login is disabled because an OAuth account is linked. Please sign in with OAuth.',
        403,
        'admin_password_login_disabled'
      );
    }

    const ip = clientIp(req);

    // 2. Enforce persistent 72-hour per-IP lock (survives across Cloudflare edge POPs)
    const lock = await checkAdminIpLock(ip);
    if (lock.locked) {
      const hoursLeft = Math.max(1, Math.ceil(lock.retryAfterSec / 3600));
      return NextResponse.json(
        {
          error: `Your IP is temporarily locked due to repeated failed logins (~${hoursLeft}h remaining).`,
          code: 'ip_locked',
          retryAfterSec: lock.retryAfterSec
        },
        {
          status: 429,
          headers: { 'Retry-After': String(lock.retryAfterSec) }
        }
      );
    }

    const body = adminLoginSchema.parse(await req.json());

    // 3. Verify 6-digit numeric captcha bound to this real IP
    const captchaOk = verifyNumericCaptcha({
      code: body.captchaCode,
      token: body.captchaToken,
      ip
    });

    if (!captchaOk) {
      const fail = await recordAdminLoginFailure(ip);
      if (fail.locked) {
        await recordAuditLog({
          action: 'admin.login_ip_banned',
          targetType: 'ip',
          targetId: ip,
          ipAddress: ip,
          metadata: { reason: 'captcha_failed', lockHours: ADMIN_IP_LOCK_HOURS }
        });
        throw new ApiError(
          `Too many failed attempts. Your IP has been locked for ${ADMIN_IP_LOCK_HOURS} hours.`,
          429,
          'ip_locked'
        );
      }
      throw new ApiError(
        `Invalid or expired numeric verification code (${fail.remainingAttempts} attempt(s) remaining before ${ADMIN_IP_LOCK_HOURS}h IP ban).`,
        401,
        'invalid_captcha'
      );
    }

    // 4. Verify admin credentials
    const db = getDb();
    const admin = await db
      .select()
      .from(users)
      .where(eq(users.email, body.email.toLowerCase()))
      .get();

    const valid =
      admin &&
      admin.role === 'admin' &&
      !admin.bannedAt &&
      admin.passwordHash &&
      (await verifyPassword(body.password, admin.passwordHash));

    if (!valid) {
      const fail = await recordAdminLoginFailure(ip);
      if (fail.locked) {
        await recordAuditLog({
          action: 'admin.login_ip_banned',
          targetType: 'ip',
          targetId: ip,
          ipAddress: ip,
          metadata: { reason: 'invalid_credentials', lockHours: ADMIN_IP_LOCK_HOURS }
        });
        throw new ApiError(
          `Too many failed attempts. Your IP has been locked for ${ADMIN_IP_LOCK_HOURS} hours.`,
          429,
          'ip_locked'
        );
      }
      throw new ApiError(
        `Invalid administrator credentials (${fail.remainingAttempts} attempt(s) remaining before ${ADMIN_IP_LOCK_HOURS}h IP ban).`,
        401,
        'invalid_credentials'
      );
    }

    // 5. Success: clear IP failure counter and establish session
    await clearAdminIpLock(ip);

    const { token, expiresAt } = await createSessionForUser({
      userId: admin.id,
      ipAddress: ip,
      userAgent: req.headers.get('user-agent') ?? undefined
    });
    await setSessionCookie(token, expiresAt);

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.login',
      targetType: 'user',
      targetId: admin.id,
      ipAddress: ip
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
