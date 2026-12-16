import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { listAllDomainsForAdmin } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const q = url.searchParams.get('q') ?? undefined;
    return NextResponse.json({ domains: listAllDomainsForAdmin(q) });
  } catch (err) {
    return handleApiError(err);
  }
}
