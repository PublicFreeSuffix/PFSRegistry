import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { renewUserDomain } from '@/services/domains';

const renewBodySchema = z
  .object({
    /** MyBlogs-compatible fields — accepted and validated, extension is fixed at +12 months */
    months: z.coerce.number().int().optional(),
    requestId: z.string().max(128).optional()
  })
  .default({});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const rl = checkRequestRateLimit(req, 'domains.renew', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many renewal requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const body = renewBodySchema.parse(await req.json().catch(() => ({})));
    const domain = await renewUserDomain({
      user,
      domainId: id,
      ipAddress: clientIp(req)
    });

    // MyBlogs-compatible response envelope: top-level newExpiresAt + months
    return NextResponse.json({
      domain,
      newExpiresAt: domain.expiresAt,
      months: 12,
      ...(body.requestId ? { requestId: body.requestId } : {})
    });
  } catch (err) {
    return handleApiError(err);
  }
}
