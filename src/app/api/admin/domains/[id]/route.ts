import { NextResponse } from 'next/server';
import { adminDomainUpdateSchema } from '@/core/validation/domain';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { adminUpdateDomain } from '@/services/domains';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = adminDomainUpdateSchema.parse(await req.json());
    const domain = await adminUpdateDomain({
      actorUserId: admin.id,
      domainId: id,
      status: body.status,
      suspendReason: body.suspendReason,
      nameservers: body.nameservers,
      ipAddress: clientIp(req)
    });
    return NextResponse.json({ domain });
  } catch (err) {
    return handleApiError(err);
  }
}
