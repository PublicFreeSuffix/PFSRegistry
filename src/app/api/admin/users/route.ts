import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { listUsersForAdmin } from '@/services/users';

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

    const all = await listUsersForAdmin(q);
    const totalUsers = all.length;
    const bannedCount = all.filter((u) => u.banned).length;

    const filtered = all.filter((u) => {
      if (status === 'active') return !u.banned;
      if (status === 'banned') return u.banned;
      if (status === 'gh_verified') return u.githubVerified;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'email':
          return a.email.localeCompare(b.email) * mult;
        case 'domainCount':
          return (a.domainCount - b.domainCount) * mult;
        case 'domainQuota':
          return (a.domainQuota - b.domainQuota) * mult;
        case 'referralCount':
          return (a.referralCount - b.referralCount) * mult;
        default:
          return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * mult;
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      users: paged,
      total,
      totalUsers,
      bannedCount,
      page: safePage,
      pageSize,
      totalPages
    });
  } catch (err) {
    return handleApiError(err);
  }
}
