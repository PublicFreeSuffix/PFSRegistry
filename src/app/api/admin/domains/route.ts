import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { listAllDomainsForAdmin } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const q = url.searchParams.get('q') ?? undefined;
    const status = (url.searchParams.get('status') ?? 'all').trim();
    const sortBy = (url.searchParams.get('sortBy') ?? 'createdAt').trim();
    const sortDir = url.searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(5, Number.parseInt(url.searchParams.get('pageSize') || '10', 10) || 10)
    );

    const all = await listAllDomainsForAdmin(q);
    const activeCount = all.filter((d) => d.status === 'active').length;
    const suspendedCount = all.filter((d) => d.status === 'suspended').length;

    const filtered = all.filter((d) => {
      if (status && status !== 'all') return d.status === status;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'fqdn':
          return a.fqdnUnicode.localeCompare(b.fqdnUnicode) * mult;
        case 'status':
          return a.status.localeCompare(b.status) * mult;
        case 'expiresAt':
          return (new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()) * mult;
        default:
          return (new Date(a.registeredAt).getTime() - new Date(b.registeredAt).getTime()) * mult;
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      domains: paged,
      total,
      activeCount,
      suspendedCount,
      page: safePage,
      pageSize,
      totalPages
    });
  } catch (err) {
    return handleApiError(err);
  }
}
