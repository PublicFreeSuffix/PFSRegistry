import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { SignInClient } from '@/components/auth/signin-client';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Sign In',
  robots: { index: false, follow: false }
};

export default async function SignInPage() {
  const { site, user } = await getPageContext();
  if (user) {
    redirect('/');
  }

  return (
    <NarrowShell site={site} user={null}>
      <Suspense fallback={null}>
        <SignInClient site={site} />
      </Suspense>
    </NarrowShell>
  );
}
