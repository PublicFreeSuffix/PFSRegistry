import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { VerifyGithubClient } from '@/components/auth/verify-github-client';
import { getPageContext } from '@/lib/page-context';
import {
  isUserGithubVerificationSatisfied,
  PENDING_GH_VERIFY_COOKIE,
  verifyPendingGithubVerifyToken
} from '@/core/auth/oauth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'GitHub Developer Verification',
  robots: { index: false, follow: false }
};

export default async function VerifyGithubPage() {
  const { site, user } = await getPageContext();
  const cookieStore = await cookies();
  const pendingUserId = verifyPendingGithubVerifyToken(
    cookieStore.get(PENDING_GH_VERIFY_COOKIE)?.value
  );

  let targetEmail: string | null = user?.email ?? null;
  if (user) {
    const db = getDb();
    const row = await db.select().from(users).where(eq(users.id, user.id)).get();
    if (row && (await isUserGithubVerificationSatisfied(row))) {
      redirect('/');
    }
  } else if (pendingUserId) {
    const db = getDb();
    const row = await db.select().from(users).where(eq(users.id, pendingUserId)).get();
    if (!row) {
      redirect('/auth/signin');
    }
    if (await isUserGithubVerificationSatisfied(row)) {
      redirect('/auth/signin');
    }
    targetEmail = row.email;
  } else {
    redirect('/auth/signin');
  }

  return (
    <NarrowShell site={site} user={user}>
      <VerifyGithubClient site={site} targetEmail={targetEmail} />
    </NarrowShell>
  );
}
