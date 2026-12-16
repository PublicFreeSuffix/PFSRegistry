import { NextResponse } from 'next/server';
import { domainUpdateNsSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { updateUserDomainNs } from '@/services/domains';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const rl = checkRequestRateLimit(req, 'domains.update', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many update requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const body = domainUpdateNsSchema.parse(await req.json());
    const domain = await updateUserDomainNs({
      user,
      domainId: id,
      nameservers: body.nameservers,
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ domain });
  } catch (err) {
    return handleApiError(err);
  }
}
