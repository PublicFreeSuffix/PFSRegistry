import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { LegalDocumentView } from '@/components/legal/legal-document-view';
import { getPageContext } from '@/lib/page-context';
import type { LegalDocSlug } from '@/core/legal/documents';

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
