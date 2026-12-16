import { NextResponse } from 'next/server';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export async function GET() {
  const rows = listEnabledSuffixes();
  return NextResponse.json({
    suffixes: rows.map((s) => ({
      id: s.id,
      suffix: s.suffix,
      suffixUnicode: s.suffixUnicode,
      source: s.source,
      maxPerUser: s.maxPerUser,
      minLabelLength: s.minLabelLength,
      maxLabelLength: s.maxLabelLength,
      externalNsForbidden: s.externalNsForbidden,
      dnssecAvailable: s.dnssecAvailable
    }))
  });
}
