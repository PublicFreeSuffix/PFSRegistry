import { NextResponse } from 'next/server';
import { domainUpdateNsSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { getUserDomainDetail, updateUserDomainNs } from '@/services/domains';

/**
 * MyBlogs-compatible `GET|PATCH /api/domains/[id]`:
 * - GET: fetch one of the caller's domains (local or upstream id)
 * - PATCH `{ nameservers }`: update delegation, same as the panel route
 */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    return NextResponse.json({ domain: getUserDomainDetail(user.id, id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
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
