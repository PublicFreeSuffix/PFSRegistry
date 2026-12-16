import { NextResponse } from 'next/server';
import { getOptionalViewer } from '@/core/auth/guards';
import { listEnabledSuffixes, listGrantedSuffixIdsForUser } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

/**
 * Public catalog for the registration page. Anonymous visitors only see
 * `shared` suffixes; signed-in users (session OR Bearer API token)
 * additionally see private suffixes explicitly granted to them
 * (admins see every enabled suffix).
 */
export async function GET(req: Request) {
  const rows = listEnabledSuffixes();
  const viewer = await getOptionalViewer(req);

  let grantedIds: Set<string> | null = null;
  if (viewer) {
    grantedIds = viewer.role === 'admin' ? null : listGrantedSuffixIdsForUser(viewer.id);
  }

  const visible = rows.filter((s) => {
    if (s.visibility !== 'private') return true;
    if (!viewer) return false;
    return grantedIds === null ? true : grantedIds.has(s.id);
  });

  return NextResponse.json({
    suffixes: visible.map((s) => ({
      id: s.id,
      suffix: s.suffix,
      suffixUnicode: s.suffixUnicode,
      source: s.source,
      visibility: s.visibility,
      maxPerUser: s.maxPerUser,
      minLabelLength: s.minLabelLength,
      maxLabelLength: s.maxLabelLength,
      externalNsForbidden: s.externalNsForbidden,
      dnssecAvailable: s.dnssecAvailable
    }))
  });
}
