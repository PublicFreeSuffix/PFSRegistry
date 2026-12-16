import { NarrowShell } from '@/components/layout/narrow-shell';
import { MyDomainsClient } from '@/components/domains/my-domains-client';
import { ApiTokensCard } from '@/components/domains/api-tokens-card';
import { getPageContext } from '@/lib/page-context';
import { listUserDomains } from '@/services/domains';

export const dynamic = 'force-dynamic';

export default async function MyDomainsPage() {
  const { site, user } = await getPageContext({ requireAuth: true });
  const domains = listUserDomains(user!.id);

  return (
    <NarrowShell site={site} user={user}>
      <MyDomainsClient
        initialDomains={domains}
        quotaUsed={user!.usedDomains}
        quotaTotal={user!.domainQuota}
      />
      <div className='mt-6'>
        <ApiTokensCard />
      </div>
    </NarrowShell>
  );
}
