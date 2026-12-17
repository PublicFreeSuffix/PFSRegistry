import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts } from '@/db/schema';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const db = getDb();

    await db
      .delete(oauthAccounts)
      .where(and(eq(oauthAccounts.id, id), eq(oauthAccounts.userId, admin.id)))
      .run();

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.oauth_unlinked',
      targetType: 'oauth_account',
      targetId: id,
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
