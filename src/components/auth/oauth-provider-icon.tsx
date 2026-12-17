'use client';

import React from 'react';
import { KeyRound } from 'lucide-react';
import type { OAuthProviderKind } from '@/services/oauth-providers';

export function OAuthProviderIcon({
  kind,
  name,
  logoDataUrl,
  className = 'h-4 w-4'
}: {
  kind: OAuthProviderKind;
  name: string;
  logoDataUrl?: string | null;
  className?: string;
}) {
  if (logoDataUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoDataUrl}
        alt={`${name} logo`}
        className={`${className} shrink-0 rounded-sm object-contain`}
      />
    );
  }

  if (kind === 'github') {
    return (
      <svg
        viewBox='0 0 24 24'
        fill='currentColor'
        aria-hidden='true'
        className={`${className} shrink-0`}
      >
        <path d='M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.4-5.26 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z' />
      </svg>
    );
  }

  if (kind === 'google') {
    return (
      <svg viewBox='0 0 24 24' aria-hidden='true' className={`${className} shrink-0`}>
        <path
          fill='#4285F4'
          d='M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z'
        />
        <path
          fill='#34A853'
          d='M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24Z'
        />
        <path
          fill='#FBBC05'
          d='M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09Z'
        />
        <path
          fill='#EA4335'
          d='M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.86 8.88 4.75 12 4.75Z'
        />
      </svg>
    );
  }

  if (kind === 'seus') {
    return (
      <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`${className} shrink-0`}>
        <rect width='24' height='24' rx='6' className='fill-primary' />
        <path
          d='M15.6 8.4c-.7-.8-1.9-1.2-3.4-1.2-2.1 0-3.5.9-3.5 2.4 0 1.4 1.1 2.1 3.1 2.5l1.1.2c1.2.2 1.8.6 1.8 1.2 0 .8-.9 1.3-2.3 1.3-1.4 0-2.4-.5-3.1-1.3l-1.3 1.3c1 1.1 2.5 1.8 4.4 1.8 2.5 0 4.2-1.1 4.2-2.9 0-1.5-1.1-2.3-3.2-2.7l-1.1-.2c-1.1-.2-1.7-.5-1.7-1.1 0-.6.7-1 1.7-1 1 0 1.8.3 2.3.9l1-1.2Z'
          className='fill-primary-foreground'
        />
      </svg>
    );
  }

  return <KeyRound className={`${className} shrink-0`} />;
}
