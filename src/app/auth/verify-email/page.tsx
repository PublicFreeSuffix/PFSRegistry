import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { VerifyEmailClient } from '@/components/auth/verify-email-client';
import {
  EMAIL_VERIFY_COOKIE,
  getPendingEmailVerification,
  verifyStateToken
} from '@/core/auth/oauth';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Verify Email',
  robots: { index: false, follow: false }
};

export default async function VerifyEmailPage() {
  const cookieStore = await cookies();
  const pendingId = verifyStateToken(cookieStore.get(EMAIL_VERIFY_COOKIE)?.value);
  if (!pendingId) {
    redirect('/auth/signin');
  }
  const pending = await getPendingEmailVerification(pendingId);
  if (!pending) {
    redirect('/auth/signin?error=oauth_failed');
  }

  const { site, user } = await getPageContext();
  if (user) {
    redirect('/');
  }

  return (
    <NarrowShell site={site} user={null}>
      <VerifyEmailClient
        providerName={pending.providerName || pending.provider}
        suggestedEmail={pending.oauthEmail || ''}
      />
    </NarrowShell>
  );
}
