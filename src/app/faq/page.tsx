import type { Metadata } from 'next';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { FaqClient } from '@/components/info/faq-client';
import { getPageContext } from '@/lib/page-context';
import { getPublicSiteConfig } from '@/services/settings';
import { getFaqItems } from '@/core/content/faq';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteConfig();
  const title = `FAQ — Free Domain & DNS Guide`;
  const description = `Frequently asked questions about ${site.brandName}: free 1–3 year domain registration, custom NS delegation (Cloudflare / IPv6 / Let's Encrypt), invite quota rewards, WHOIS, and anti-abuse.`;
  return {
    title,
    description,
    openGraph: {
      title: `${title} | ${site.brandName}`,
      description,
      type: 'website'
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ${site.brandName}`,
      description
    }
  };
}

export default async function FaqPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const vars = {
    brandName: site.brandName,
    initialQuota: site.initialUserQuota,
    inviteReward: site.inviteRewardQuota
  };
  const items = getFaqItems(vars);

  // Schema.org FAQPage JSON-LD for rich search snippets
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.aEn
      }
    }))
  };

  return (
    <NarrowShell site={site} user={user}>
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')
        }}
      />
      <FaqClient vars={vars} />
    </NarrowShell>
  );
}
