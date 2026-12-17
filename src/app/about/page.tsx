import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { AboutClient } from '@/components/info/about-client';
import { getPageContext } from '@/lib/page-context';
import { getPublicSiteConfig } from '@/services/settings';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteConfig();
  const title = `About ${site.brandName}`;
  const description = `Learn about ${site.brandName}, a public-benefit free domain project offering 1–3 year registration, custom NS delegation, and free renewals with zero ads.`;
  return {
    title,
    description,
    alternates: { canonical: '/about' },
    openGraph: { title, description, url: '/about', type: 'website' },
    twitter: { card: 'summary_large_image', title, description }
  };
}

export default async function AboutPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  const db = getDb();
  const countRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(ne(domains.status, 'released'))
    .get();
  const totalRegisteredDomains = Number(countRow?.count ?? 0);
  const activeSuffixCount = (await listEnabledSuffixes()).length;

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
