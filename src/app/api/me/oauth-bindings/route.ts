import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts } from '@/db/schema';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { listActiveOAuthProviders, resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { hasUserEverEarnedOAuthBonus } from '@/services/oauth-rewards';

export const dynamic = 'force-dynamic';

/**
 * Lists the signed-in user's OAuth bindings plus every enabled provider they could bind,
 * annotated with the one-time channel bonus and whether the user is still eligible for it.
 */
export async function GET() {
  try {
    const user = await requireUser();
    const db = getDb();

    const [bindings, providers, userHasEverEarnedBonus] = await Promise.all([
      db
        .select()
        .from(oauthAccounts)
        .where(eq(oauthAccounts.userId, user.id))
        .orderBy(asc(oauthAccounts.createdAt))
        .all(),
      listActiveOAuthProviders(),
      hasUserEverEarnedOAuthBonus(user.id)
    ]);

    const annotatedProviders = await Promise.all(
      providers.map(async (p) => {
        const resolved = await resolveOAuthProviderBySlug(p.slug);
        const signupBonusQuota = Math.max(0, resolved?.signupBonusQuota ?? 0);
        const alreadyBound = bindings.some((b) => b.provider === p.slug);
        return {
          ...p,
          signupBonusQuota,
          // The bonus is strictly one-time: only for a user who has never earned one
          canEarnBonus: signupBonusQuota > 0 && !userHasEverEarnedBonus && !alreadyBound
        };
      })
    );

    return NextResponse.json({
      bindings: bindings.map((b) => ({
        id: b.id,
        provider: b.provider,
        providerAccountId: b.providerAccountId,
        providerEmail: b.providerEmail,
        providerUsername: b.providerUsername,
        createdAt: b.createdAt.toISOString()
      })),
      providers: annotatedProviders,
      userHasEverEarnedBonus
    });
  } catch (err) {
    return handleApiError(err);
  }
}
