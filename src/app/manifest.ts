import type { MetadataRoute } from 'next';
import { getPublicSiteConfig } from '@/services/settings';

export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let brandName = 'PFS Registry';
  try {
    brandName = (await getPublicSiteConfig()).brandName;
  } catch {
    // Fallback during build
  }

  return {
    name: `${brandName} — Free Domain Name For Everyone`,
    short_name: brandName,
    description: 'Free domain name registration and management control panel.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#09090b',
    categories: ['utilities', 'developer', 'productivity'],
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any'
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'maskable'
      }
    ],
    shortcuts: [
      {
        name: 'Search Domains',
        short_name: 'Search',
        url: '/'
      },
      {
        name: 'My Domains',
        short_name: 'Domains',
        url: '/domains'
      }
    ]
  };
}
