import type { Metadata } from 'next';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { SettingsClient } from '@/components/settings/settings-client';
import { getPageContext } from '@/lib/page-context';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts } from '@/db/schema';
import { listActiveOAuthProviders, resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { hasUserEverEarnedOAuthBonus } from '@/services/oauth-rewards';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Account Settings',
  robots: { index: false, follow: false }
};

export default async function SettingsPage() {
  const { site, user } = await getPageContext({ requireAuth: true });
  const userId = user!.id;

  const db = getDb();
  const [bindings, providers, userHasEverEarnedBonus] = await Promise.all([
    db
      .select()
      .from(oauthAccounts)
      .where(eq(oauthAccounts.userId, userId))
      .orderBy(asc(oauthAccounts.createdAt))
      .all(),
    listActiveOAuthProviders(),
    hasUserEverEarnedOAuthBonus(userId)
  ]);

  const annotatedProviders = await Promise.all(
    providers.map(async (p) => {
      const resolved = await resolveOAuthProviderBySlug(p.slug);
      const signupBonusQuota = Math.max(0, resolved?.signupBonusQuota ?? 0);
      const alreadyBound = bindings.some((b) => b.provider === p.slug);
      return {
        ...p,
        signupBonusQuota,
        canEarnBonus: signupBonusQuota > 0 && !userHasEverEarnedBonus && !alreadyBound
      };
    })
  );

  return (
    <NarrowShell site={site} user={user}>
      <SettingsClient
        user={{
          email: user!.email,
          name: user!.name,
          avatarUrl: user!.avatarUrl,
          role: user!.role,
          domainQuota: user!.domainQuota,
          usedDomains: user!.usedDomains
        }}
        bindings={bindings.map((b) => ({
          id: b.id,
          provider: b.provider,
          providerAccountId: b.providerAccountId,
          providerEmail: b.providerEmail,
          providerUsername: b.providerUsername,
          createdAt: b.createdAt.toISOString()
        }))}
        providers={annotatedProviders}
        userHasEverEarnedBonus={userHasEverEarnedBonus}
      />
    </NarrowShell>
  );
}
