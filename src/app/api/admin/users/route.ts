import { NextResponse } from 'next/server';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { listUsersForAdmin } from '@/services/users';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const q = url.searchParams.get('q') ?? undefined;
    return NextResponse.json({ users: listUsersForAdmin(q) });
  } catch (err) {
    return handleApiError(err);
  }
}
