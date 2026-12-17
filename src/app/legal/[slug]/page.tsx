import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { LegalDocumentView } from '@/components/legal/legal-document-view';
import { getPageContext } from '@/lib/page-context';
import { getLegalDocument, type LegalDocSlug } from '@/core/legal/documents';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

const VALID_SLUGS = new Set<string>([
  'terms',
  'privacy',
  'domain-registration',
  'aup',
  'cookies',
  'whois-policy',
  'dispute-policy',
  'disclaimer'
]);

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!VALID_SLUGS.has(slug)) return {};
  const site = await getPublicSiteConfig();
  const doc = getLegalDocument(slug as LegalDocSlug, 'en', site);
  return {
    title: doc.title,
    description: doc.subtitle,
    alternates: { canonical: `/legal/${slug}` },
    openGraph: {
      title: `${doc.title} | ${site.brandName}`,
      description: doc.subtitle,
      url: `/legal/${slug}`,
      type: 'article'
    },
    twitter: {
      card: 'summary_large_image',
      title: `${doc.title} | ${site.brandName}`,
      description: doc.subtitle
    }
  };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!VALID_SLUGS.has(slug)) {
    notFound();
  }

  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  return (
    <NarrowShell site={site} user={user}>
      <LegalDocumentView slug={slug as LegalDocSlug} site={site} requestOrigin={origin} />
    </NarrowShell>
  );
}
