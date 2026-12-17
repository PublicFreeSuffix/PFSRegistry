import Providers from '@/components/layout/providers';
import { Toaster } from '@/components/ui/sonner';
import { fontVariables } from '@/components/themes/font.config';
import { DEFAULT_THEME, THEMES } from '@/components/themes/theme.config';
import ThemeProvider from '@/components/themes/theme-provider';
import { cn } from '@/lib/utils';
import { LOCALE_COOKIE_NAME, resolveLocale } from '@/core/i18n';
import { getPublicSiteConfig } from '@/services/settings';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import NextTopLoader from 'nextjs-toploader';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import '../styles/globals.css';

const META_THEME_COLORS = {
  light: '#ffffff',
  dark: '#09090b'
};

async function resolveMetadataBase(appPublicUrl?: string, homepageUrl?: string): Promise<URL> {
  const configured = appPublicUrl?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured);
    } catch {
      // ignore
    }
  }
  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') || h.get('host');
    const proto = h.get('x-forwarded-proto') || (host?.startsWith('localhost') ? 'http' : 'https');
    if (host) return new URL(`${proto}://${host}`);
  } catch {
    // ignore during static generation
  }
  if (homepageUrl?.trim()) {
    try {
      return new URL(homepageUrl.trim());
    } catch {
      // ignore
    }
  }
  return new URL('http://localhost:3000');
}

export async function generateMetadata(): Promise<Metadata> {
  let brandName = 'PFS Registry';
  let appPublicUrl = '';
  let homepageUrl = '';
  try {
    const site = await getPublicSiteConfig();
    brandName = site.brandName;
    appPublicUrl = site.appPublicUrl;
    homepageUrl = site.homepageUrl;
  } catch {
    // Fallback during static analysis / early boot
  }

  const metadataBase = await resolveMetadataBase(appPublicUrl, homepageUrl);
  const titleDefault = `${brandName} — Free Domain Name For Everyone`;
  const description = `Register your free domain name for 1–3 years on ${brandName} with instant availability check, custom nameserver (NS) delegation for Cloudflare/DNS, free renewals, and zero ads.`;

  return {
    metadataBase,
    applicationName: brandName,
    title: {
      default: titleDefault,
      template: `%s | ${brandName}`
    },
    description,
    keywords: [
      'free domain',
      'free domain name',
      'free dns',
      'custom nameservers',
      'free subdomain',
      'developer domain',
      'cloudflare dns',
      brandName
    ],
    authors: [{ name: brandName }],
    creator: brandName,
    publisher: brandName,
    alternates: {
      canonical: '/'
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1
      }
    },
    openGraph: {
      type: 'website',
      siteName: brandName,
      title: titleDefault,
      description,
      url: '/',
      images: [
        {
          url: '/opengraph-image',
          width: 1200,
          height: 630,
          alt: titleDefault
        }
      ]
    },
    twitter: {
      card: 'summary_large_image',
      title: titleDefault,
      description,
      images: ['/opengraph-image']
    },
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: brandName
    },
    icons: {
      icon: '/icons/icon-192.svg',
      apple: '/icons/icon-192.svg'
    }
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: META_THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: META_THEME_COLORS.dark }
  ],
  width: 'device-width',
  initialScale: 1
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const headerStore = await headers();

  let siteTheme = DEFAULT_THEME;
  let gaId = '';
  try {
    const site = await getPublicSiteConfig();
    if (THEMES.some((t) => t.value === site.uiTheme)) {
      siteTheme = site.uiTheme;
    }
    gaId = site.gaId;
  } catch {
    // Fallback during early boot
  }

  const locale = resolveLocale({
    cookieLocale: cookieStore.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguage: headerStore.get('accept-language')
  });

  return (
    <html lang={locale} suppressHydrationWarning data-theme={siteTheme}>
      <body
        className={cn(
          'bg-background overflow-x-hidden overscroll-none font-sans antialiased',
          fontVariables
        )}
      >
        <NextTopLoader color='var(--primary)' showSpinner={false} />
        <NuqsAdapter>
          <ThemeProvider
            attribute='class'
            defaultTheme='system'
            enableSystem
            disableTransitionOnChange
            enableColorScheme
          >
            <Providers activeThemeValue={siteTheme} initialLocale={locale} gaId={gaId}>
              <Toaster position='top-center' />
              {children}
            </Providers>
          </ThemeProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
