import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { ContactClient } from '@/components/info/contact-client';
import { getPageContext } from '@/lib/page-context';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteConfig();
  const title = `Contact ${site.brandName}`;
  const description = `Get in touch with the ${site.brandName} team for domain support, privacy inquiries, or community collaboration.`;
  return {
    title,
    description,
    alternates: { canonical: '/contact' },
    openGraph: { title, description, url: '/contact', type: 'website' },
    twitter: { card: 'summary_large_image', title, description }
  };
}

export default async function ContactPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  return (
    <NarrowShell site={site} user={user}>
      <ContactClient site={site} requestOrigin={origin} />
    </NarrowShell>
  );
}
