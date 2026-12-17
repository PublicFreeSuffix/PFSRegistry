import { redirect } from 'next/navigation';
import { getCurrentSessionUser } from '@/core/auth/session';
import { getPublicSiteConfig } from '@/services/settings';
import { countUserActiveDomains } from '@/services/domains';
import type { ShellUser } from '@/components/layout/narrow-shell';

export async function getPageContext(options?: {
  allowIncompleteSetup?: boolean;
  requireAuth?: boolean;
  requireAdmin?: boolean;
}) {
  const site = await getPublicSiteConfig();

  if (!site.setupCompleted && !options?.allowIncompleteSetup) {
    redirect('/setup');
  }

  const rawUser = await getCurrentSessionUser();
  const user: ShellUser | null = rawUser
    ? {
        id: rawUser.id,
        email: rawUser.email,
        name: rawUser.name,
        avatarUrl: rawUser.avatarUrl,
        role: rawUser.role,
        domainQuota: rawUser.domainQuota,
        usedDomains: await countUserActiveDomains(rawUser.id),
        inviteCode: rawUser.inviteCode
      }
    : null;

  if (options?.requireAuth && !user) {
    redirect('/auth/signin');
  }

  if (options?.requireAdmin && user?.role !== 'admin') {
    redirect('/');
  }

  return { site, user };
}
