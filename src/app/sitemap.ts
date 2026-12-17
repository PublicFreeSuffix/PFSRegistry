import type { MetadataRoute } from 'next';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

const LEGAL_SLUGS = [
  'terms',
  'privacy',
  'domain-registration',
  'aup',
  'cookies',
  'whois-policy',
  'dispute-policy',
  'disclaimer'
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let baseUrl = '';
  try {
    const site = await getPublicSiteConfig();
    baseUrl = site.appPublicUrl || site.homepageUrl.trim();
  } catch {
    // ignore
  }
  if (!baseUrl) {
    baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || '';
  }
  baseUrl = (baseUrl || 'https://example.org').replace(/\/+$/, '');
  const now = new Date();

  const corePages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/faq`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/abuse`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 }
  ];

  const legalPages: MetadataRoute.Sitemap = LEGAL_SLUGS.map((slug) => ({
    url: `${baseUrl}/legal/${slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.5
  }));

  return [...corePages, ...legalPages];
}
