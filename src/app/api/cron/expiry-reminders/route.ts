import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { sendExpiryReminders } from '@/services/webhook-sync';

export const dynamic = 'force-dynamic';

/**
 * POST /api/cron/expiry-reminders
 * Triggered by an external cron with `Authorization: Bearer <CRON_SECRET>`
 * or by an authenticated administrator.
 */
export async function POST(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = req.headers.get('authorization') ?? '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (cronSecret && bearer && bearer === cronSecret) {
      const summary = await sendExpiryReminders();
      return NextResponse.json({ ok: true, ...summary });
    }

    await requireAdmin();
    const summary = await sendExpiryReminders();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return handleApiError(err);
  }
}
