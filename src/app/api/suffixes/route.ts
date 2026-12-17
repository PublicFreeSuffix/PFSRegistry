import { NextResponse } from 'next/server';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

/**
 * Public catalog of enabled suffixes available for registration on this panel.
 */
export async function GET() {
  const rows = await listEnabledSuffixes();
  return NextResponse.json({
    suffixes: rows.map((s) => ({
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
