import { NextResponse } from 'next/server';
import { z } from 'zod';
import { whoisContactFieldsSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { updateUserDomainWhois } from '@/services/domains';

const updateWhoisBodySchema = z.object({
  contact: whoisContactFieldsSchema,
  label: z.string().trim().max(60).optional()
});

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
    const body = updateWhoisBodySchema.parse(await req.json());
    const domain = await updateUserDomainWhois({
      user,
      domainId: id,
      contact: body.contact,
      label: body.label,
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ domain });
  } catch (err) {
    return handleApiError(err);
  }
}
