import { NextResponse } from 'next/server';
import { setupWizardSchema } from '@/core/validation/domain';
import { createSessionForUser, setSessionCookie } from '@/core/auth/session';
import { ApiError, handleApiError } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { isSetupCompleted } from '@/services/settings';
import { runInitialSetup } from '@/services/setup';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ setupCompleted: await isSetupCompleted() });
}

export async function POST(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'setup.submit');
    if (!rl.allowed) {
      throw new ApiError('Too many setup attempts', 429, 'rate_limited');
    }

    const body = setupWizardSchema.parse(await req.json());
    const ipAddress = clientIp(req);
    const { adminId, email } = await runInitialSetup(body, ipAddress);

    const { token, expiresAt } = await createSessionForUser({
      userId: adminId,
      ipAddress,
      userAgent: req.headers.get('user-agent') ?? undefined
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({ ok: true, adminId, email }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
