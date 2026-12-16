import { NextResponse } from 'next/server';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { renewUserDomain } from '@/services/domains';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const rl = checkRequestRateLimit(req, 'domains.renew', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many renewal requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const domain = await renewUserDomain({
      user,
      domainId: id,
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ domain });
  } catch (err) {
    return handleApiError(err);
  }
}
