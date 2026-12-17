import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains } from '@/db/schema';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { syncSingleDomainFromUpstream } from '@/services/webhook-sync';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const rl = checkRequestRateLimit(req, 'domains.update', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many sync requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const db = getDb();
    const owned =
      user.role === 'admin'
        ? await db.select({ id: domains.id }).from(domains).where(eq(domains.id, id)).get()
        : db
            .select({ id: domains.id })
            .from(domains)
            .where(and(eq(domains.id, id), eq(domains.userId, user.id)))
            .get();

    if (!owned) {
      throw new ApiError('Domain not found', 404, 'domain_not_found');
    }

    const result = await syncSingleDomainFromUpstream(id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
