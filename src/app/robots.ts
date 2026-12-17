import type { MetadataRoute } from 'next';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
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
  baseUrl = baseUrl.replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/faq', '/about', '/contact', '/abuse', '/legal/'],
        disallow: ['/admin', '/api/', '/setup', '/domains', '/invites', '/register', '/auth/']
      }
    ],
    ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml` } : {})
  };
}
