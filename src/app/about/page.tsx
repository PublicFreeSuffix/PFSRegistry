import { headers } from 'next/headers';
import { ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { AboutClient } from '@/components/info/about-client';
import { getPageContext } from '@/lib/page-context';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export default async function AboutPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  const db = getDb();
  const countRow = db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(ne(domains.status, 'released'))
    .get();
  const totalRegisteredDomains = Number(countRow?.count ?? 0);
  const activeSuffixCount = listEnabledSuffixes().length;

  return (
    <NarrowShell site={site} user={user}>
      <AboutClient
        site={site}
        requestOrigin={origin}
        totalRegisteredDomains={totalRegisteredDomains}
        activeSuffixCount={activeSuffixCount}
      />
    </NarrowShell>
  );
}
