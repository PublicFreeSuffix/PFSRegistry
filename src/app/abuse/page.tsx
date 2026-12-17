import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { AbuseReportClient } from '@/components/info/abuse-client';
import { getPageContext } from '@/lib/page-context';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteConfig();
  const title = `Report Abuse & Earn Quota Rewards`;
  const description = `Report phishing, malware, spam, or policy abuse on ${site.brandName}. Verified community abuse reports earn bonus free domain registration quota.`;
  return {
    title,
    description,
    alternates: { canonical: '/abuse' },
    openGraph: {
      title: `${title} | ${site.brandName}`,
      description,
      url: '/abuse',
      type: 'website'
    },
    twitter: { card: 'summary_large_image', title: `${title} | ${site.brandName}`, description }
  };
}

export default async function AbuseReportPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  return (
    <NarrowShell site={site} user={user}>
      <AbuseReportClient site={site} requestOrigin={origin} userEmail={user?.email ?? null} />
    </NarrowShell>
  );
}
