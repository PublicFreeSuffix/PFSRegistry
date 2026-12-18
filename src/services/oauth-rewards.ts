import { and, eq, gt, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts, oauthRewardLedger, users } from '@/db/schema';
import { resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { recordAuditLog } from '@/core/events/listeners';

export type OAuthIntegrationReason = 'signup' | 'login-bind' | 'bind' | 'github-verify';

export interface OAuthIntegrationOutcome {
  /** Whether a quota bonus was granted during this call */
  rewarded: boolean;
  /** Quota granted in this call (0 when none) */
  quotaAwarded: number;
}

/**
 * Whether the local user has EVER received an OAuth bonus (any identity, any provider).
 */
export async function hasUserEverEarnedOAuthBonus(userId: string): Promise<boolean> {
  const db = getDb();
  const row = await db
    .select({ id: oauthRewardLedger.id })
    .from(oauthRewardLedger)
    .where(and(eq(oauthRewardLedger.userId, userId), gt(oauthRewardLedger.quotaAwarded, 0)))
    .get();
  return Boolean(row);
}

/**
 * Whether this OAuth identity has already been integrated with the registry before
 * (regardless of whether it earned a bonus at the time).
 */
export async function isOAuthIdentityAlreadyIntegrated(
  provider: string,
  providerAccountId: string
): Promise<boolean> {
  const db = getDb();
  const row = await db
    .select({ id: oauthRewardLedger.id })
    .from(oauthRewardLedger)
    .where(
      and(
        eq(oauthRewardLedger.provider, provider),
        eq(oauthRewardLedger.providerAccountId, providerAccountId)
      )
    )
    .get();
  return Boolean(row);
}

/**
 * Records the FIRST-EVER integration of an OAuth identity (provider + providerAccountId)
 * with the registry and grants the channel signup bonus at most ONCE:
 *
 * 1. Identity uniqueness — the ledger keeps one row per (provider, providerAccountId),
 *    so an external OAuth account can trigger a bonus only once in the lifetime of the
 *    system, no matter which local account it is later bound to.
 * 2. User uniqueness — a local user can receive the bonus only once. After unbinding,
 *    binding a different OAuth account never re-triggers the reward.
 *
 * Call this exactly once whenever a NEW oauth_accounts row is created (registration,
 * sign-in binding via verified email, explicit bind, or GitHub developer verification).
 * When the OAuth identity was integrated before, a zero-award ledger row already exists
 * and this call is a guaranteed no-op.
 */
export async function recordOAuthFirstIntegration(params: {
  userId: string;
  provider: string;
  providerAccountId: string;
  reason: OAuthIntegrationReason;
}): Promise<OAuthIntegrationOutcome> {
  const db = getDb();
  const now = new Date();

  // 1. Identity already integrated once → never rewarded again
  if (await isOAuthIdentityAlreadyIntegrated(params.provider, params.providerAccountId)) {
    return { rewarded: false, quotaAwarded: 0 };
  }

  const resolved = await resolveOAuthProviderBySlug(params.provider);
  const bonus = Math.max(0, resolved?.signupBonusQuota ?? 0);

  // 2. User already earned a bonus before (via signup or an earlier binding) →
  //    consume this identity without awarding anything
  const userAlreadyRewarded = await hasUserEverEarnedOAuthBonus(params.userId);
  const award = userAlreadyRewarded ? 0 : bonus;

  // 3. Consume the identity in the ledger. The unique index makes concurrent or
  //    duplicated calls safe: the losing insert becomes a no-award outcome.
  let identityConsumed = false;
  try {
    await db
      .insert(oauthRewardLedger)
      .values({
        id: crypto.randomUUID(),
        userId: params.userId,
        provider: params.provider,
        providerAccountId: params.providerAccountId,
        quotaAwarded: award,
        reason: params.reason,
        createdAt: now
      })
      .run();
    identityConsumed = true;
  } catch {
    identityConsumed = false;
  }

  if (!identityConsumed || award === 0) {
    return { rewarded: false, quotaAwarded: 0 };
  }

  await db
    .update(users)
    .set({
      domainQuota: sql`${users.domainQuota} + ${award}`,
      updatedAt: now
    })
    .where(eq(users.id, params.userId))
    .run();

  await recordAuditLog({
    actorUserId: params.userId,
    action: 'oauth.bonus_granted',
    targetType: 'oauth_provider',
    targetId: params.provider,
    metadata: {
      provider: params.provider,
      providerAccountId: params.providerAccountId,
      reason: params.reason,
      quotaAwarded: award
    }
  });

  return { rewarded: true, quotaAwarded: award };
}

/**
 * Unbinds one of the current user's OAuth bindings with safety rails:
 * - The binding must belong to the user.
 * - The last remaining login method cannot be removed (no binding left + no password).
 * - GitHub bindings additionally clear the 1:1 developer-verification fields.
 */
export type UnbindOAuthResult = { ok: true; provider: string } | { ok: false; code: string };

export async function unbindOAuthAccountForUser(params: {
  userId: string;
  bindingId: string;
}): Promise<UnbindOAuthResult> {
  const db = getDb();
  const now = new Date();

  const binding = await db
    .select()
    .from(oauthAccounts)
    .where(eq(oauthAccounts.id, params.bindingId))
    .get();
  if (!binding || binding.userId !== params.userId) {
    return { ok: false, code: 'not_found' };
  }

  const user = await db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!user) return { ok: false, code: 'not_found' };

  const allBindings = await db
    .select({ id: oauthAccounts.id, provider: oauthAccounts.provider })
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, params.userId))
    .all();

  if (allBindings.length <= 1 && !user.passwordHash) {
    // Removing the only login method would lock the account out forever
    return { ok: false, code: 'last_login_method' };
  }

  await db.delete(oauthAccounts).where(eq(oauthAccounts.id, binding.id)).run();

  if (binding.provider === 'github') {
    await db
      .update(users)
      .set({
        githubAccountId: null,
        githubUsername: null,
        githubCreatedAt: null,
        githubVerifiedAt: null,
        updatedAt: now
      })
      .where(eq(users.id, params.userId))
      .run();
  }

  await recordAuditLog({
    actorUserId: params.userId,
    action: 'oauth.unbind',
    targetType: 'oauth_account',
    targetId: binding.id,
    metadata: { provider: binding.provider, providerAccountId: binding.providerAccountId }
  });

  return { ok: true, provider: binding.provider };
}
