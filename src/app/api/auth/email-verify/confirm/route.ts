import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { confirmEmailVerification, EMAIL_VERIFY_COOKIE, verifyStateToken } from '@/core/auth/oauth';
import { createSessionForUser, setSessionCookie } from '@/core/auth/session';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { clientIp } from '@/core/net/real-ip';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/email-verify/confirm
 * Body: { code: string }
 * Verifies the 6-digit code, then either binds the OAuth identity to the existing
 * local account with that email, or creates the new account (invite + channel
 * rewards applied). Starts a session and returns the redirect target.
 */
export async function POST(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'auth.emailConfirm');
    if (!rl.allowed) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const cookieStore = await cookies();
    const pendingId = verifyStateToken(cookieStore.get(EMAIL_VERIFY_COOKIE)?.value);
    if (!pendingId) {
      return NextResponse.json({ error: 'session_expired' }, { status: 400 });
    }

    const body = (await req.json()) as { code?: string };
    const result = await confirmEmailVerification(pendingId, body.code ?? '', {
      ipAddress: clientIp(req)
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: 400 });
    }

    const { token, expiresAt } = await createSessionForUser({
      userId: result.user.id,
      ipAddress: clientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined
    });
    await setSessionCookie(token, expiresAt);
    cookieStore.delete(EMAIL_VERIFY_COOKIE);

    if (result.isNewUser) {
      const redirectUrl = new URL('/auth/welcome', req.url);
      redirectUrl.searchParams.set('provider', result.providerName || result.user.name);
      if (result.rewards) {
        redirectUrl.searchParams.set('initial', String(result.rewards.initialQuota));
        redirectUrl.searchParams.set('invite', String(result.rewards.inviteReward));
        redirectUrl.searchParams.set('channel', String(result.rewards.signupBonus));
        redirectUrl.searchParams.set('quota', String(result.user.domainQuota));
      }
      return NextResponse.json({ ok: true, redirect: redirectUrl.toString() });
    }

    return NextResponse.json({ ok: true, redirect: '/' });
  } catch {
    return NextResponse.json({ error: 'confirm_failed' }, { status: 400 });
  }
}
