import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { reconcileAllDomainsFromUpstream } from '@/services/webhook-sync';

export async function POST() {
  try {
    await requireAdmin();
    const summary = await reconcileAllDomainsFromUpstream();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return handleApiError(err);
  }
}
