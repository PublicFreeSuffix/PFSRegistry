'use client';

import React from 'react';
import Script from 'next/script';

const VALID_GA_ID = /^(G|AW|GT|UA)-[A-Z0-9-]+$/i;

export function GoogleAnalytics({ gaId }: { gaId?: string | null }) {
  const cleaned = gaId?.trim() ?? '';
  if (!cleaned || !VALID_GA_ID.test(cleaned)) {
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
