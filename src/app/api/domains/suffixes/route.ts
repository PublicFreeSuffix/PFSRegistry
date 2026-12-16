import { NextResponse } from 'next/server';
import { getOptionalViewer } from '@/core/auth/guards';
import { listSuffixCatalogForApi } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

/**
 * MyBlogs-compatible suffix catalog (`GET /api/domains/suffixes`).
 * Works with session cookies and Bearer API tokens alike:
 * - anonymous: shared suffixes, `ownedByViewer: false`
 * - user token: + private granted suffixes, those flagged `ownedByViewer: true`
 * - admin token: every enabled suffix flagged `ownedByViewer: true`
 * `?owned=1` filters to the viewer-owned rows only.
 */
export async function GET(req: Request) {
  const viewer = await getOptionalViewer(req);
  const catalog = listSuffixCatalogForApi(viewer);

  const ownedOnly = ['1', 'true'].includes(new URL(req.url).searchParams.get('owned') ?? '');
  const rows = ownedOnly ? catalog.filter((s) => s.ownedByViewer) : catalog;

  return NextResponse.json({ suffixes: rows });
}
