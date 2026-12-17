'use client';

import React, { useEffect } from 'react';
import { ActiveThemeProvider } from '../themes/active-theme';
import QueryProvider from './query-provider';
import { I18nProvider } from '@/components/i18n/i18n-provider';
import { CookieConsentProvider } from '@/components/legal/cookie-consent';
import { GoogleAnalytics } from '@/components/analytics/google-analytics';
import type { Locale } from '@/core/i18n';

export default function Providers({
  activeThemeValue,
  initialLocale,
  gaId,
  children
}: {
  activeThemeValue: string;
  initialLocale: Locale;
  gaId?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV !== 'production') {
      // In development a service worker can serve stale JS chunks after code changes,
      // leaving the UI un-hydrated (buttons that silently do nothing). Remove any leftovers.
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        void caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys.filter((k) => k.startsWith('pfs-registry-pwa')).map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }
      return;
    }

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore service worker registration errors in unsupported environments
    });
  }, []);

  return (
    <ActiveThemeProvider initialTheme={activeThemeValue}>
      <I18nProvider initialLocale={initialLocale}>
        <QueryProvider>
          <CookieConsentProvider>
            <GoogleAnalytics gaId={gaId} />
            {children}
          </CookieConsentProvider>
        </QueryProvider>
      </I18nProvider>
    </ActiveThemeProvider>
  );
}
