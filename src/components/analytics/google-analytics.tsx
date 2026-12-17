'use client';

import React from 'react';
import Script from 'next/script';
import { useCookieConsent } from '@/components/legal/cookie-consent';

// Accepts G- (GA4), GT- (Google tag), GTM- (Tag Manager container), AW- (Google Ads) and
// UA- (legacy). Keep in sync with GA_TAG_ID_RE in src/core/validation/domain.ts.
const VALID_GA_ID = /^(?:GTM|G|GT|AW|UA)-[A-Z0-9-]+$/i;

/**
 * GDPR-compliant Google Analytics 4 loader.
 * Strictly waits for explicit analytics cookie consent (`consent.analytics === true`)
 * before loading `gtag.js` or sending any telemetry.
 */
export function GoogleAnalytics({ gaId }: { gaId?: string | null }) {
  const { consent } = useCookieConsent();
  const cleaned = gaId?.trim() ?? '';

  if (!cleaned || !VALID_GA_ID.test(cleaned) || !consent?.analytics) {
    return null;
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleaned)}`}
        strategy='afterInteractive'
      />
      <Script id='ga4-init' strategy='afterInteractive'>
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', ${JSON.stringify(cleaned)}, { anonymize_ip: true });
        `}
      </Script>
    </>
  );
}
