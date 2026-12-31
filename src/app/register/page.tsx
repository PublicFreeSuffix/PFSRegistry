import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { suffixes, users } from '@/db/schema';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { RegisterClient } from '@/components/domains/register-client';
import { getPageContext } from '@/lib/page-context';
import { isUserGithubVerificationSatisfied } from '@/core/auth/oauth';
import { listUserContacts } from '@/services/domains';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Register Domain',
  robots: { index: false, follow: false }
};

export default async function RegisterPage({
  searchParams
}: {
  searchParams: Promise<{ suffixId?: string; label?: string }>;
}) {
  const { site, user } = await getPageContext({ requireAuth: true });
  const db = getDb();
  const fullUser = await db.select().from(users).where(eq(users.id, user!.id)).get();
  if (fullUser && !(await isUserGithubVerificationSatisfied(fullUser))) {
    redirect('/auth/verify-github');
  }
  const params = await searchParams;
  const suffixId = params.suffixId?.trim();
  const label = params.label?.trim().toLowerCase();

  if (!suffixId || !label) {
    redirect('/');
  }

  const suffix = await db.select().from(suffixes).where(eq(suffixes.id, suffixId)).get();
  if (!suffix || !suffix.enabled) {
    redirect('/');
  }

  const contacts = (await listUserContacts(user!.id)).map((c) => ({
    id: c.id,
    handle: c.handle,
    label: c.label,
    firstName: c.firstName,
    lastName: c.lastName,
    email: c.email,
    country: c.country,
    province: c.province,
    city: c.city
  }));

  return (
    <NarrowShell site={site} user={user}>
      <RegisterClient
        suffix={{
          id: suffix.id,
          suffix: suffix.suffix,
          suffixUnicode: suffix.suffixUnicode,
          externalNsForbidden: suffix.externalNsForbidden
        }}
        label={label}
        contacts={contacts}
        userEmail={user!.email}
        quotaUsed={user!.usedDomains}
        quotaTotal={user!.domainQuota}
        disabledNsPresets={site.disabledNsPresets ?? []}
        forumUrl={site.forumUrl ?? ''}
      />
    </NarrowShell>
  );
}
