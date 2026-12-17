import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { adminUserActionSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import { banUserCascade, unbanUser } from '@/services/users';

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = adminUserActionSchema.parse(await req.json());
    const ipAddress = clientIp(req);

    if (body.action === 'ban') {
      const result = await banUserCascade({
        actorUserId: admin.id,
        targetUserId: id,
        reason: body.reason,
        ipAddress
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === 'unban') {
      const result = await unbanUser({
        actorUserId: admin.id,
        targetUserId: id,
        restoreDomains: true,
        ipAddress
      });
      return NextResponse.json({ ok: true, ...result });
    }

    const db = getDb();
    const target = await db.select().from(users).where(eq(users.id, id)).get();
    if (!target) throw new ApiError('User not found', 404, 'user_not_found');

    if (body.action === 'set_quota') {
      if (body.domainQuota === undefined) {
        throw new ApiError('domainQuota is required', 400, 'validation_error');
      }
      await db
        .update(users)
        .set({ domainQuota: body.domainQuota, updatedAt: new Date() })
        .where(eq(users.id, id))
        .run();
      await recordAuditLog({
        actorUserId: admin.id,
        action: 'admin.user_quota_updated',
        targetType: 'user',
        targetId: id,
        ipAddress,
        metadata: { domainQuota: body.domainQuota }
      });
      return NextResponse.json({ ok: true, domainQuota: body.domainQuota });
    }

    if (body.action === 'set_role') {
      if (!body.role) throw new ApiError('role is required', 400, 'validation_error');
      if (id === admin.id && body.role !== 'admin') {
        throw new ApiError('Cannot demote yourself', 400, 'cannot_demote_self');
      }
      await db
        .update(users)
        .set({ role: body.role, updatedAt: new Date() })
        .where(eq(users.id, id))
        .run();
      await recordAuditLog({
        actorUserId: admin.id,
        action: 'admin.user_role_updated',
        targetType: 'user',
        targetId: id,
        ipAddress,
        metadata: { role: body.role }
      });
      return NextResponse.json({ ok: true, role: body.role });
    }

    throw new ApiError('Unsupported action', 400, 'bad_request');
  } catch (err) {
    return handleApiError(err);
  }
}
