import { NextResponse } from 'next/server';
import { clientIp } from '@/core/net/real-ip';
import {
  checkAdminIpLock,
  generateNumericCaptcha,
  hasAdminLinkedOAuth
} from '@/core/auth/admin-security';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (await hasAdminLinkedOAuth()) {
    return NextResponse.json(
      {
        error: 'Administrator password login is disabled because an OAuth account is linked.',
        code: 'admin_password_login_disabled'
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ip = clientIp(req);
  const lock = await checkAdminIpLock(ip);
  if (lock.locked) {
    const hoursLeft = Math.max(1, Math.ceil(lock.retryAfterSec / 3600));
    return NextResponse.json(
      {
        error: `Too many failed attempts. Your IP is locked for ~${hoursLeft} hour(s).`,
        code: 'ip_locked',
        retryAfterSec: lock.retryAfterSec
      },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(lock.retryAfterSec)
        }
      }
    );
  }

  const captcha = generateNumericCaptcha(ip);
  return NextResponse.json(
    {
      svgDataUrl: captcha.svgDataUrl,
      captchaToken: captcha.captchaToken,
      expiresAt: captcha.expiresAt
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
