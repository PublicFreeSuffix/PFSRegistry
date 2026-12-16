'use client';

import React, { useEffect } from 'react';
import { ActiveThemeProvider } from '../themes/active-theme';
import QueryProvider from './query-provider';
import { I18nProvider } from '@/components/i18n/i18n-provider';
import type { Locale } from '@/core/i18n';

export default function Providers({
  activeThemeValue,
  initialLocale,
  children
}: {
  activeThemeValue: string;
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore service worker registration errors in unsupported environments
      });
    }
  }, []);

  return (
    <ActiveThemeProvider initialTheme={activeThemeValue}>
      <I18nProvider initialLocale={initialLocale}>
        <QueryProvider>{children}</QueryProvider>
      </I18nProvider>
    </ActiveThemeProvider>
  );
}
