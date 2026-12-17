import { ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { DomainSearchClient } from '@/components/home/domain-search-client';
import { ShowcaseSections } from '@/components/home/showcase-sections';
import { getPageContext } from '@/lib/page-context';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { site, user } = await getPageContext();
  const suffixes = listEnabledSuffixes().map((s) => ({
    id: s.id,
    suffix: s.suffix,
    suffixUnicode: s.suffixUnicode,
    maxPerUser: s.maxPerUser,
    minLabelLength: s.minLabelLength,
    maxLabelLength: s.maxLabelLength,
    externalNsForbidden: s.externalNsForbidden
  }));

  const db = getDb();
  const countRow = db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(ne(domains.status, 'released'))
    .get();
  const totalRegisteredDomains = Number(countRow?.count ?? 0);

  return (
    <NarrowShell site={site} user={user}>
      <DomainSearchClient
        suffixes={suffixes}
        user={user}
        totalRegisteredDomains={totalRegisteredDomains}
      />
      <div className='mt-6'>
        <ShowcaseSections
          brandName={site.brandName}
          totalRegisteredDomains={totalRegisteredDomains}
        />
      </div>
    </NarrowShell>
  );
}
