import { NextResponse } from 'next/server';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { resendUserDomainWhoisVerification } from '@/services/domains';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const rl = checkRequestRateLimit(req, 'domains.update', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many verification resend requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const result = await resendUserDomainWhoisVerification({
      user,
      domainId: id
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
