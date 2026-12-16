import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { auditLogs, emailLogs, webhookDeliveries } from '@/db/schema';
import { handleApiError, requireAdmin } from '@/core/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    const db = getDb();
    const audits = db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(50)
      .all();

    const emails = db
      .select()
      .from(emailLogs)
      .orderBy(desc(emailLogs.createdAt))
      .limit(50)
      .all();

    const webhooks = db
      .select()
      .from(webhookDeliveries)
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(50)
      .all();

    return NextResponse.json({
      auditLogs: audits.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString()
      })),
      emailLogs: emails.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString()
      })),
      webhookDeliveries: webhooks.map((w) => ({
        ...w,
        createdAt: w.createdAt.toISOString()
      }))
    });
  } catch (err) {
    return handleApiError(err);
  }
}
