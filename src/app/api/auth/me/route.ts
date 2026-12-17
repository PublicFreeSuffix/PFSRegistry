import { NextResponse } from 'next/server';
import { getCurrentSessionUser } from '@/core/auth/session';
import { getPublicSiteConfig } from '@/services/settings';
import { countUserActiveDomains } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET() {
  const site = await getPublicSiteConfig();
  const user = await getCurrentSessionUser();

  if (!user) {
    return NextResponse.json({ user: null, site });
  }

  const usedDomains = await countUserActiveDomains(user.id);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      role: user.role,
      domainQuota: user.domainQuota,
      usedDomains,
      inviteCode: user.inviteCode,
      locale: user.locale
    },
    site
  });
}
