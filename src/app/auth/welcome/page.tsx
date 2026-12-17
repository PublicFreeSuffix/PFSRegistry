import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { WelcomeClient } from '@/components/auth/welcome-client';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Welcome',
  robots: { index: false, follow: false }
};

export default async function WelcomePage() {
  const { site, user } = await getPageContext();

  return (
    <NarrowShell site={site} user={user}>
      <Suspense fallback={null}>
        <WelcomeClient site={site} signedIn={Boolean(user)} />
      </Suspense>
    </NarrowShell>
  );
}
