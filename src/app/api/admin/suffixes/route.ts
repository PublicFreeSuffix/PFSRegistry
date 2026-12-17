import { NextResponse } from 'next/server';
import { adminSuffixUpsertSchema } from '@/core/validation/domain';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import {
  listAllSuffixesWithCounts,
  syncSuffixesFromUpstream,
  upsertSuffix
} from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ suffixes: await listAllSuffixesWithCounts() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (raw.action === 'sync') {
      const summary = await syncSuffixesFromUpstream();
      return NextResponse.json({
        ok: true,
        ...summary,
        suffixes: await listAllSuffixesWithCounts()
      });
    }
    const parsed = adminSuffixUpsertSchema.parse(raw);
    const created = await upsertSuffix(parsed);
    return NextResponse.json({ suffix: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
