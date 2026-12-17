import { ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { DomainSearchClient } from '@/components/home/domain-search-client';
import { ShowcaseSections } from '@/components/home/showcase-sections';
import { HomeFaqPreview } from '@/components/home/home-faq-preview';
import { getPageContext } from '@/lib/page-context';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { site, user } = await getPageContext();
  const suffixes = (await listEnabledSuffixes()).map((s) => ({
    id: s.id,
    suffix: s.suffix,
    suffixUnicode: s.suffixUnicode,
    maxPerUser: s.maxPerUser,
    minLabelLength: s.minLabelLength,
    maxLabelLength: s.maxLabelLength,
    externalNsForbidden: s.externalNsForbidden
  }));

  const db = getDb();
  const countRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(ne(domains.status, 'released'))
    .get();
  const totalRegisteredDomains = Number(countRow?.count ?? 0);

  const canonicalUrl = site.appPublicUrl || site.homepageUrl.trim();
  const siteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.brandName,
    description: `${site.brandName} — Free Domain Name For Everyone. Instant free 1–3 year domain registration with custom nameserver delegation.`,
    ...(canonicalUrl ? { url: canonicalUrl } : {})
  };

  return (
    <NarrowShell site={site} user={user}>
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(siteJsonLd).replace(/</g, '\\u003c')
        }}
      />
      <DomainSearchClient
        suffixes={suffixes}
        user={user}
        totalRegisteredDomains={totalRegisteredDomains}
        inviteEnabled={site.inviteEnabled}
        inviteRewardQuota={site.inviteRewardQuota}
      />
      <div className='mt-6 space-y-6'>
        <ShowcaseSections
          brandName={site.brandName}
          totalRegisteredDomains={totalRegisteredDomains}
        />
        <HomeFaqPreview
          vars={{
            brandName: site.brandName,
            initialQuota: site.initialUserQuota,
            inviteReward: site.inviteRewardQuota
          }}
        />
      </div>
    </NarrowShell>
  );
}
