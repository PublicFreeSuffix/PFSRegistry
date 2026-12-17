import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { EMAIL_VERIFY_COOKIE, submitVerificationEmail, verifyStateToken } from '@/core/auth/oauth';
import { checkRequestRateLimit } from '@/core/net/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/email-verify/start
 * Body: { email: string }
 * Sends a 6-digit verification code to the submitted email for the pending OAuth
 * registration identified by the signed EMAIL_VERIFY_COOKIE.
 */
export async function POST(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'auth.emailSend');
    if (!rl.allowed) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const cookieStore = await cookies();
    const pendingId = verifyStateToken(cookieStore.get(EMAIL_VERIFY_COOKIE)?.value);
    if (!pendingId) {
      return NextResponse.json({ error: 'session_expired' }, { status: 400 });
    }

    const body = (await req.json()) as { email?: string };
    const result = await submitVerificationEmail(pendingId, body.email ?? '');

    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: 400 });
    }

    return NextResponse.json({ ok: true, email: result.email });
  } catch {
    return NextResponse.json({ error: 'send_failed' }, { status: 400 });
  }
}
