import { NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { getPublicSiteConfig } from '@/services/settings';
import { getUserReferralOverview } from '@/services/users';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const site = await getPublicSiteConfig();
    const overview = await getUserReferralOverview(user.id);
    return NextResponse.json({
      inviteCode: user.inviteCode,
      inviteEnabled: site.inviteEnabled,
      inviteOnlyMode: site.inviteOnlyMode,
      rewardQuota: site.inviteRewardQuota,
      ...overview
    });
  } catch (err) {
    return handleApiError(err);
  }
}
