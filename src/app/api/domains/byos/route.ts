import { NextResponse } from 'next/server';
import { ApiError, getOptionalViewer, handleApiError } from '@/core/auth/guards';
import { listByosForApi } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

/**
 * MyBlogs-compatible `GET /api/domains/byos`: the viewer's own-suffix rows.
 * Platform suffixes granted to the user appear here exactly like their own
 * BYOS onboarding rows (`grantedByPlatform: true`, `managedByViewer: false`)
 * — full registration parity, zero management rights. Anonymous callers get
 * 401, matching the upstream contract.
 */
export async function GET(req: Request) {
  try {
    const viewer = await getOptionalViewer(req);
    if (!viewer) {
      throw new ApiError('Authentication required', 401, 'unauthorized');
    }
    return NextResponse.json({ domains: listByosForApi(viewer) });
  } catch (err) {
    return handleApiError(err);
  }
}
