import type { Metadata } from 'next';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { MyDomainsClient } from '@/components/domains/my-domains-client';
import { getPageContext } from '@/lib/page-context';
import { listUserDomains } from '@/services/domains';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'My Domains',
  robots: { index: false, follow: false }
};

export default async function MyDomainsPage() {
  const { site, user } = await getPageContext({ requireAuth: true });
  const domains = await listUserDomains(user!.id);

  return (
    <NarrowShell site={site} user={user}>
      <MyDomainsClient
        initialDomains={domains}
        quotaUsed={user!.usedDomains}
        quotaTotal={user!.domainQuota}
        disabledNsPresets={site.disabledNsPresets ?? []}
        forumUrl={site.forumUrl ?? ''}
      />
    </NarrowShell>
  );
}
