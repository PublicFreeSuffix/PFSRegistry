import type { Metadata } from 'next';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { InvitesClient } from '@/components/invites/invites-client';
import { getPageContext } from '@/lib/page-context';
import { getUserReferralOverview } from '@/services/users';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Invite Friends',
  robots: { index: false, follow: false }
};

export default async function InvitesPage() {
  const { site, user } = await getPageContext({ requireAuth: true });
  const overview = await getUserReferralOverview(user!.id);

  return (
    <NarrowShell site={site} user={user}>
      <InvitesClient
        inviteCode={user!.inviteCode}
        inviteEnabled={site.inviteEnabled}
        rewardQuota={site.inviteRewardQuota}
        publicAppUrl={site.appPublicUrl}
        totalInvites={overview.totalInvites}
        totalEarned={overview.totalEarned}
        history={overview.history}
      />
    </NarrowShell>
  );
}
