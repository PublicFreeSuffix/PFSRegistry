import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  oauthAccounts,
  pendingEmailVerifications,
  referrals,
  users,
  type PendingEmailVerification,
  type User
} from '@/db/schema';
import { generateInviteCode, sha256Hex } from '@/core/crypto/secrets';
import { eventBus } from '@/core/events/bus';
import { ensureEventListenersRegistered } from '@/core/events/listeners';
import { getSetting, getSettingBool, getSettingInt } from '@/services/settings';
import { resolveOAuthProviderBySlug, type ResolvedOAuthProvider } from '@/services/oauth-providers';
import { recordOAuthFirstIntegration, type OAuthIntegrationReason } from '@/services/oauth-rewards';
import { sendMail } from '@/core/drivers/mail';
import { buildEmailVerificationEmail } from '@/core/drivers/mail/templates';

export type OAuthProvider = string;

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
}

export async function getOAuthProviderConfig(
  provider: OAuthProvider
): Promise<OAuthProviderConfig | null> {
  const resolved = await resolveOAuthProviderBySlug(provider);
  if (!resolved) return null;
  return { clientId: resolved.clientId, clientSecret: resolved.clientSecret };
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildOAuthAuthorizeUrl(params: {
  provider: ResolvedOAuthProvider;
  redirectUri: string;
  state: string;
  codeChallenge?: string;
}): string {
  const { provider } = params;
  const qs = new URLSearchParams({
    client_id: provider.clientId,
    redirect_uri: params.redirectUri,
    scope: provider.scopes || 'openid profile email',
    state: params.state
  });

  if (provider.kind !== 'github') {
    qs.set('response_type', 'code');
  }
  if (provider.kind === 'google') {
    qs.set('prompt', 'select_account');
  }
  if (provider.usePkce && params.codeChallenge) {
    qs.set('code_challenge', params.codeChallenge);
    qs.set('code_challenge_method', 'S256');
  }

  const sep = provider.authorizationUrl.includes('?') ? '&' : '?';
  return `${provider.authorizationUrl}${sep}${qs.toString()}`;
}

export interface OAuthProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  username: string | null;
  /** ISO 8601 timestamp from GitHub `created_at` */
  createdAt?: string | null;
}

export const PENDING_GH_VERIFY_COOKIE = 'pfs_gh_verify_pending';

function pendingCookieKey(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.APP_SECRET ||
    'pfsregistry-default-pending-verify-key';
  return crypto.createHash('sha256').update(raw).digest();
}

export function signPendingGithubVerifyToken(userId: string, ttlSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', pendingCookieKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyPendingGithubVerifyToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return null;
  const expected = crypto
    .createHmac('sha256', pendingCookieKey())
    .update(`${userId}.${expStr}`)
    .digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(sig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export function checkGithubAccountAge(
  createdAt: Date | string | null | undefined,
  minAgeMonths: number,
  now: Date = new Date()
): { eligible: boolean; requiredMonths: number } {
  if (!minAgeMonths || minAgeMonths <= 0) {
    return { eligible: true, requiredMonths: 0 };
  }
  if (!createdAt) {
    return { eligible: false, requiredMonths: minAgeMonths };
  }
  const created = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(created.getTime())) {
    return { eligible: false, requiredMonths: minAgeMonths };
  }
  const threshold = new Date(now);
  threshold.setMonth(threshold.getMonth() - minAgeMonths);
  return {
    eligible: created.getTime() <= threshold.getTime(),
    requiredMonths: minAgeMonths
  };
}

export async function isUserGithubVerificationSatisfied(
  user: User,
  now: Date = new Date()
): Promise<boolean> {
  if (!(await getSettingBool('auth.requireGithubVerify'))) return true;
  if (user.role === 'admin') return true;
  if (!user.githubVerifiedAt) return false;
  const minMonths = await getSettingInt('auth.githubMinAgeMonths', 0);
  if (minMonths > 0) {
    return checkGithubAccountAge(user.githubCreatedAt, minMonths, now).eligible;
  }
  return true;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length < 2) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Parse an upstream OAuth endpoint response as JSON. When the upstream returns
 * a non-JSON body (e.g. a Cloudflare "error code: 520" HTML/text page), raise a
 * descriptive error that includes the HTTP status and a body snippet so the
 * audit trail shows exactly what the upstream sent.
 */
async function parseUpstreamJson(
  res: Response,
  providerName: string,
  step: 'token exchange' | 'userinfo'
): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `${providerName} ${step} returned a non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`
    );
  }
}

export async function exchangeOAuthCodeForProfile(params: {
  provider: ResolvedOAuthProvider;
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}): Promise<OAuthProfile> {
  const { provider } = params;

  if (provider.kind === 'github') {
    const tokenRes = await fetch(provider.tokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: provider.clientId,
        client_secret: provider.clientSecret,
        code: params.code,
        redirect_uri: params.redirectUri
      })
    });
    const tokenData = (await parseUpstreamJson(tokenRes, provider.name, 'token exchange')) as {
      access_token?: string;
      error?: string;
    };
    if (!tokenData.access_token) {
      throw new Error(tokenData.error || 'GitHub token exchange failed');
    }

    const headers = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PFSRegistry'
    };

    const userRes = await fetch(provider.userInfoUrl, { headers });
    const ghUser = (await parseUpstreamJson(userRes, provider.name, 'userinfo')) as {
      id: number;
      login: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
      created_at?: string | null;
    };

    let email = ghUser.email ?? '';
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', { headers });
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary =
        emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified) ?? emails[0];
      email = primary?.email ?? '';
    }

    if (!email) {
      throw new Error('GitHub account does not expose a verified email address');
    }

    return {
      provider: provider.slug,
      providerAccountId: String(ghUser.id),
      email: email.trim().toLowerCase(),
      name: ghUser.name?.trim() || ghUser.login,
      avatarUrl: ghUser.avatar_url ?? null,
      username: ghUser.login,
      createdAt: ghUser.created_at ?? null
    };
  }

  // Standard OAuth 2.0 / OIDC flow (SEUS, Google, Authentik, Keycloak, Logto, Custom OIDC, etc.)
  const tokenBody = new URLSearchParams({
    client_id: provider.clientId,
    code: params.code,
    grant_type: 'authorization_code',
    redirect_uri: params.redirectUri
  });
  if (provider.clientSecret) {
    tokenBody.set('client_secret', provider.clientSecret);
  }
  if (provider.usePkce && params.codeVerifier) {
    tokenBody.set('code_verifier', params.codeVerifier);
  }

  const tokenRes = await fetch(provider.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: tokenBody
  });
  const tokenData = (await parseUpstreamJson(tokenRes, provider.name, 'token exchange')) as {
    access_token?: string;
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!tokenData.access_token) {
    throw new Error(
      tokenData.error_description || tokenData.error || `${provider.name} token exchange failed`
    );
  }

  let claims: Record<string, unknown> = {};
  if (provider.userInfoUrl) {
    const profileRes = await fetch(provider.userInfoUrl, {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/json',
        'User-Agent': 'PFSRegistry'
      }
    });
    if (profileRes.ok) {
      claims = (await parseUpstreamJson(profileRes, provider.name, 'userinfo')) as Record<
        string,
        unknown
      >;
    }
  }

  const idClaims = tokenData.id_token ? decodeJwtPayload(tokenData.id_token) : null;
  const merged = { ...(idClaims ?? {}), ...claims };

  const rawSub = merged.sub ?? merged.id ?? merged.user_id;
  const rawEmail = typeof merged.email === 'string' ? merged.email : '';
  const rawUsername =
    (typeof merged.preferred_username === 'string' && merged.preferred_username) ||
    (typeof merged.username === 'string' && merged.username) ||
    (typeof merged.login === 'string' && merged.login) ||
    null;
  const rawName =
    (typeof merged.name === 'string' && merged.name.trim()) ||
    (typeof merged.nickname === 'string' && merged.nickname.trim()) ||
    rawUsername ||
    (rawEmail ? rawEmail.split('@')[0] : 'User');
  const rawAvatar =
    (typeof merged.picture === 'string' && merged.picture) ||
    (typeof merged.avatar_url === 'string' && merged.avatar_url) ||
    (typeof merged.avatar === 'string' && merged.avatar) ||
    null;

  if (!rawSub) {
    throw new Error(`${provider.name} account did not return an identifier and email address`);
  }

  // Some OAuth channels (e.g. LinuxSB) deliberately do not pass a real email address for
  // privacy. Fall back to a deterministic placeholder email derived from the stable subject
  // ID so registration still works; account matching continues to key on the (provider, id)
  // binding, which is checked first in completeOAuthSignIn.
  const email = rawEmail ? rawEmail.trim().toLowerCase() : `${rawSub}@${provider.slug}.oauth`;

  return {
    provider: provider.slug,
    providerAccountId: String(rawSub),
    email,
    name: rawName,
    avatarUrl: rawAvatar,
    username: rawUsername
  };
}

export class OAuthSignInError extends Error {
  constructor(
    public readonly code:
      | 'banned'
      | 'invite_required'
      | 'oauth_failed'
      | 'github_account_too_new'
      | 'github_already_linked',
    message: string
  ) {
    super(message);
    this.name = 'OAuthSignInError';
  }
}

/**
 * Links & verifies a GitHub developer account to an existing user (e.g. signed in via Google).
 * Enforces strict 1:1 mapping (one GitHub account -> at most one local user, and vice versa)
 * and the configured minimum GitHub account age.
 */
export async function linkAndVerifyGithubForUser(params: {
  userId: string;
  profile: OAuthProfile;
  now?: Date;
}): Promise<User> {
  if (params.profile.provider !== 'github') {
    throw new OAuthSignInError('oauth_failed', 'GitHub OAuth profile is required');
  }
  const db = getDb();
  const now = params.now ?? new Date();
  const user = await db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!user) {
    throw new OAuthSignInError('oauth_failed', 'Target user not found');
  }
  if (user.bannedAt) {
    throw new OAuthSignInError('banned', 'Account is banned');
  }

  const existingOauth = await db
    .select()
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, 'github'),
        eq(oauthAccounts.providerAccountId, params.profile.providerAccountId)
      )
    )
    .get();
  if (existingOauth && existingOauth.userId !== user.id) {
    throw new OAuthSignInError(
      'github_already_linked',
      'This GitHub account is already linked to another user.'
    );
  }

  const existingUserByGh = await db
    .select()
    .from(users)
    .where(eq(users.githubAccountId, params.profile.providerAccountId))
    .get();
  if (existingUserByGh && existingUserByGh.id !== user.id) {
    throw new OAuthSignInError(
      'github_already_linked',
      'This GitHub account is already linked to another user.'
    );
  }

  if (user.githubAccountId && user.githubAccountId !== params.profile.providerAccountId) {
    throw new OAuthSignInError(
      'github_already_linked',
      'Your account is already bound to a different GitHub account.'
    );
  }

  const minMonths = await getSettingInt('auth.githubMinAgeMonths', 0);
  const ageCheck = checkGithubAccountAge(params.profile.createdAt, minMonths, now);
  if (!ageCheck.eligible) {
    throw new OAuthSignInError(
      'github_account_too_new',
      `Your GitHub account must be at least ${minMonths} month(s) old to complete verification.`
    );
  }

  const ghCreatedAt = params.profile.createdAt ? new Date(params.profile.createdAt) : null;

  if (!existingOauth) {
    await db
      .insert(oauthAccounts)
      .values({
        id: crypto.randomUUID(),
        userId: user.id,
        provider: 'github',
        providerAccountId: params.profile.providerAccountId,
        providerEmail: params.profile.email,
        providerUsername: params.profile.username,
        createdAt: now
      })
      .run();

    // First-ever integration of this GitHub identity → one-time channel bonus may apply
    await recordOAuthFirstIntegration({
      userId: user.id,
      provider: 'github',
      providerAccountId: params.profile.providerAccountId,
      reason: 'github-verify'
    });
  }

  await db
    .update(users)
    .set({
      githubAccountId: params.profile.providerAccountId,
      githubUsername: params.profile.username,
      githubCreatedAt: ghCreatedAt && !Number.isNaN(ghCreatedAt.getTime()) ? ghCreatedAt : null,
      githubVerifiedAt: now,
      updatedAt: now
    })
    .where(eq(users.id, user.id))
    .run();

  return (await db.select().from(users).where(eq(users.id, user.id)).get())!;
}

export async function completeOAuthSignIn(params: {
  profile: OAuthProfile;
  inviteCode?: string | null;
  ipAddress?: string;
  locale?: string;
}): Promise<{
  user: User;
  isNewUser: boolean;
  needsGithubVerification: boolean;
  /** Reward breakdown — only present when a brand-new user was just registered */
  rewards?: { initialQuota: number; inviteReward: number; signupBonus: number };
}> {
  ensureEventListenersRegistered();
  const db = getDb();
  const now = new Date();
  const requireGhVerify = await getSettingBool('auth.requireGithubVerify');
  const minGhMonths = await getSettingInt('auth.githubMinAgeMonths', 0);
  const ghCreatedDate =
    params.profile.provider === 'github' && params.profile.createdAt
      ? new Date(params.profile.createdAt)
      : null;
  const validGhCreatedDate =
    ghCreatedDate && !Number.isNaN(ghCreatedDate.getTime()) ? ghCreatedDate : null;

  // Privacy-first OAuth channels (e.g. LinuxSB) may not pass a real email address.
  // Fall back to a deterministic placeholder so registration still completes.
  const userEmail =
    params.profile.email.trim().toLowerCase() ||
    `${params.profile.providerAccountId}@${params.profile.provider}.oauth`;

  if (params.profile.provider === 'github' && requireGhVerify && minGhMonths > 0) {
    const ageCheck = checkGithubAccountAge(validGhCreatedDate, minGhMonths, now);
    if (!ageCheck.eligible) {
      throw new OAuthSignInError(
        'github_account_too_new',
        `Your GitHub account must be at least ${minGhMonths} month(s) old to sign in.`
      );
    }
  }

  const existingBinding = await db
    .select({ user: users })
    .from(oauthAccounts)
    .innerJoin(users, eq(oauthAccounts.userId, users.id))
    .where(
      and(
        eq(oauthAccounts.provider, params.profile.provider),
        eq(oauthAccounts.providerAccountId, params.profile.providerAccountId)
      )
    )
    .get();

  if (existingBinding) {
    if (existingBinding.user.bannedAt) {
      throw new OAuthSignInError('banned', 'Account is banned');
    }
    let finalUser = existingBinding.user;
    if (params.profile.provider === 'github') {
      await db
        .update(users)
        .set({
          githubAccountId: params.profile.providerAccountId,
          githubUsername: params.profile.username,
          ...(validGhCreatedDate ? { githubCreatedAt: validGhCreatedDate } : {}),
          githubVerifiedAt: existingBinding.user.githubVerifiedAt ?? now,
          updatedAt: now
        })
        .where(eq(users.id, existingBinding.user.id))
        .run();
      finalUser = (await db
        .select()
        .from(users)
        .where(eq(users.id, existingBinding.user.id))
        .get())!;
    }
    return {
      user: finalUser,
      isNewUser: false,
      needsGithubVerification: !(await isUserGithubVerificationSatisfied(finalUser, now))
    };
  }

  const existingByEmail = await db.select().from(users).where(eq(users.email, userEmail)).get();

  if (existingByEmail) {
    if (existingByEmail.bannedAt) {
      throw new OAuthSignInError('banned', 'Account is banned');
    }
    if (params.profile.provider === 'github') {
      if (
        existingByEmail.githubAccountId &&
        existingByEmail.githubAccountId !== params.profile.providerAccountId
      ) {
        throw new OAuthSignInError(
          'github_already_linked',
          'This email account is already linked to a different GitHub account.'
        );
      }
      const otherGhOwner = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.githubAccountId, params.profile.providerAccountId))
        .get();
      if (otherGhOwner && otherGhOwner.id !== existingByEmail.id) {
        throw new OAuthSignInError(
          'github_already_linked',
          'This GitHub account is already linked to another user.'
        );
      }
    }

    await db
      .insert(oauthAccounts)
      .values({
        id: crypto.randomUUID(),
        userId: existingByEmail.id,
        provider: params.profile.provider,
        providerAccountId: params.profile.providerAccountId,
        providerEmail: params.profile.email,
        providerUsername: params.profile.username,
        createdAt: now
      })
      .run();

    // First-ever integration of this identity with an existing account → one-time bonus
    await recordOAuthFirstIntegration({
      userId: existingByEmail.id,
      provider: params.profile.provider,
      providerAccountId: params.profile.providerAccountId,
      reason: 'login-bind'
    });

    if (params.profile.provider === 'github') {
      await db
        .update(users)
        .set({
          githubAccountId: params.profile.providerAccountId,
          githubUsername: params.profile.username,
          githubCreatedAt: validGhCreatedDate,
          githubVerifiedAt: now,
          updatedAt: now
        })
        .where(eq(users.id, existingByEmail.id))
        .run();
    }

    const refreshed = (await db
      .select()
      .from(users)
      .where(eq(users.id, existingByEmail.id))
      .get())!;
    return {
      user: refreshed,
      isNewUser: false,
      needsGithubVerification: !(await isUserGithubVerificationSatisfied(refreshed, now))
    };
  }

  const inviteEnabled = await getSettingBool('invite.enabled');
  const inviteOnlyMode = await getSettingBool('invite.onlyMode');
  const rewardQuota = inviteEnabled ? await getSettingInt('invite.rewardQuota', 1) : 0;

  const normalizedInvite = params.inviteCode?.trim().toUpperCase() || '';
  let inviter: User | null = null;
  if (normalizedInvite) {
    const found = await db.select().from(users).where(eq(users.inviteCode, normalizedInvite)).get();
    if (found && !found.bannedAt) {
      inviter = found;
    }
  }

  if (inviteOnlyMode && !inviter) {
    throw new OAuthSignInError(
      'invite_required',
      'Invite-only registration is enabled. A valid invite code is required.'
    );
  }

  const { user: createdUser, rewards } = await registerNewOAuthUser({
    profile: params.profile,
    email: userEmail,
    inviter,
    inviteEnabled,
    rewardQuota,
    locale: params.locale,
    ipAddress: params.ipAddress,
    now
  });

  return {
    user: createdUser,
    isNewUser: true,
    needsGithubVerification: !(await isUserGithubVerificationSatisfied(createdUser, now)),
    rewards
  };
}

/**
 * Shared core for creating a brand-new user from a (verified) OAuth identity:
 * generates the invite code, applies initial quota + invite reward, records the one-time
 * channel signup bonus via the OAuth reward ledger, writes the OAuth binding and the
 * referral ledger, and emits registration events.
 */
async function registerNewOAuthUser(params: {
  profile: OAuthProfile;
  /** Final, verified email for the new account */
  email: string;
  inviter: User | null;
  inviteEnabled: boolean;
  rewardQuota: number;
  locale?: string;
  ipAddress?: string;
  now?: Date;
}): Promise<{
  user: User;
  rewards: { initialQuota: number; inviteReward: number; signupBonus: number };
}> {
  ensureEventListenersRegistered();
  const db = getDb();
  const now = params.now ?? new Date();
  const initialQuota = await getSettingInt('quota.initialPerUser', 2);
  const inviter = params.inviter && !params.inviter.bannedAt ? params.inviter : null;
  const inviteReward = params.inviteEnabled && inviter ? params.rewardQuota : 0;
  const finalQuota = initialQuota + inviteReward;

  let newInviteCode = generateInviteCode(8);
  while (await db.select().from(users).where(eq(users.inviteCode, newInviteCode)).get()) {
    newInviteCode = generateInviteCode(8);
  }

  const newUserId = crypto.randomUUID();

  await db
    .insert(users)
    .values({
      id: newUserId,
      email: params.email,
      name: params.profile.name,
      avatarUrl: params.profile.avatarUrl,
      role: 'user',
      domainQuota: finalQuota,
      inviteCode: newInviteCode,
      invitedById: inviter?.id ?? null,
      locale: params.locale ?? 'en',
      ...(params.profile.provider === 'github'
        ? {
            githubAccountId: params.profile.providerAccountId,
            githubUsername: params.profile.username,
            githubCreatedAt: params.profile.createdAt ? new Date(params.profile.createdAt) : null,
            githubVerifiedAt: now
          }
        : {}),
      lastLoginIp: params.ipAddress ?? null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now
    })
    .run();

  await db
    .insert(oauthAccounts)
    .values({
      id: crypto.randomUUID(),
      userId: newUserId,
      provider: params.profile.provider,
      providerAccountId: params.profile.providerAccountId,
      providerEmail: params.profile.email || params.email,
      providerUsername: params.profile.username,
      createdAt: now
    })
    .run();

  // One-time channel signup bonus, granted through the reward ledger (anti-farming)
  const bonusOutcome = await recordOAuthFirstIntegration({
    userId: newUserId,
    provider: params.profile.provider,
    providerAccountId: params.profile.providerAccountId,
    reason: 'signup'
  });

  if (inviter && inviteReward > 0) {
    await db
      .update(users)
      .set({
        domainQuota: sql`${users.domainQuota} + ${inviteReward}`,
        updatedAt: now
      })
      .where(eq(users.id, inviter.id))
      .run();

    await db
      .insert(referrals)
      .values({
        id: crypto.randomUUID(),
        inviterId: inviter.id,
        inviteeId: newUserId,
        inviterReward: inviteReward,
        inviteeReward: inviteReward,
        createdAt: now
      })
      .run();
  }

  const createdUser = (await db.select().from(users).where(eq(users.id, newUserId)).get())!;

  await eventBus.emit('user.registered', {
    userId: createdUser.id,
    email: createdUser.email,
    name: createdUser.name,
    quota: createdUser.domainQuota,
    provider: params.profile.provider,
    ipAddress: params.ipAddress
  });

  if (inviter && inviteReward > 0) {
    const refreshedInviter = await db.select().from(users).where(eq(users.id, inviter.id)).get();
    await eventBus.emit('referral.completed', {
      inviterId: inviter.id,
      inviterEmail: inviter.email,
      inviterName: inviter.name,
      inviterNewQuota: refreshedInviter?.domainQuota ?? inviter.domainQuota + inviteReward,
      inviteeId: createdUser.id,
      inviteeEmail: createdUser.email,
      inviteeName: createdUser.name,
      inviteeNewQuota: createdUser.domainQuota,
      rewardQuota: inviteReward
    });
  }

  return {
    user: createdUser,
    rewards: {
      initialQuota,
      inviteReward,
      signupBonus: bonusOutcome.quotaAwarded
    }
  };
}

/**
 * Binds an OAuth provider identity to an already signed-in user (e.g. an administrator
 * created with email+password during Setup who wants one-click OAuth sign-in, or a user
 * binding additional channels from the settings page).
 */
export async function bindOAuthAccountToUser(params: {
  userId: string;
  profile: OAuthProfile;
  reason?: OAuthIntegrationReason;
}): Promise<void> {
  const db = getDb();
  const now = new Date();
  const user = await db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!user || user.bannedAt) {
    throw new OAuthSignInError('oauth_failed', 'Target user not found or banned');
  }

  // Ensure this external OAuth account is not already bound to a different local user
  const existingExternal = await db
    .select()
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, params.profile.provider),
        eq(oauthAccounts.providerAccountId, params.profile.providerAccountId)
      )
    )
    .get();
  if (existingExternal && existingExternal.userId !== user.id) {
    throw new OAuthSignInError(
      'github_already_linked',
      `This ${params.profile.provider} account is already linked to another user.`
    );
  }
  if (existingExternal && existingExternal.userId === user.id) {
    return; // Already linked
  }

  // Remove any previous binding for this same provider on this user before inserting new one
  await db
    .delete(oauthAccounts)
    .where(
      and(eq(oauthAccounts.userId, user.id), eq(oauthAccounts.provider, params.profile.provider))
    )
    .run();

  await db
    .insert(oauthAccounts)
    .values({
      id: crypto.randomUUID(),
      userId: user.id,
      provider: params.profile.provider,
      providerAccountId: params.profile.providerAccountId,
      providerEmail: params.profile.email,
      providerUsername: params.profile.username,
      createdAt: now
    })
    .run();

  if (params.profile.provider === 'github') {
    const ghCreatedAt = params.profile.createdAt ? new Date(params.profile.createdAt) : null;
    await db
      .update(users)
      .set({
        githubAccountId: params.profile.providerAccountId,
        githubUsername: params.profile.username,
        githubCreatedAt: ghCreatedAt && !Number.isNaN(ghCreatedAt.getTime()) ? ghCreatedAt : null,
        githubVerifiedAt: now,
        updatedAt: now
      })
      .where(eq(users.id, user.id))
      .run();
  }

  // New binding created → record first-ever integration; one-time bonus may apply
  await recordOAuthFirstIntegration({
    userId: user.id,
    provider: params.profile.provider,
    providerAccountId: params.profile.providerAccountId,
    reason: params.reason ?? 'bind'
  });
}

/* ------------------------------------------------------------------ *
 * OAuth registration email verification (mandatory for all channels)
 * ------------------------------------------------------------------ */

export const EMAIL_VERIFY_COOKIE = 'pfs_email_pending';

/** Pending row / cookie lifetime before an email is submitted */
const PENDING_COLLECT_TTL_MS = 30 * 60_000;
/** Verification code lifetime after the email has been submitted */
const EMAIL_CODE_TTL_MS = 10 * 60_000;
/** Max code entry attempts per pending verification */
const MAX_EMAIL_VERIFY_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Generic HMAC-signed short-lived state token (same key family as the pending
 * GitHub verification cookie). The cookie only carries the pending-row id —
 * the verification code itself lives server-side so it cannot be read client-side.
 */
export function signStateToken(value: string, ttlSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${value}.${exp}`;
  const sig = crypto.createHmac('sha256', pendingCookieKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyStateToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [value, expStr, sig] = parts;
  if (!value) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return null;
  const expected = crypto
    .createHmac('sha256', pendingCookieKey())
    .update(`${value}.${expStr}`)
    .digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(sig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return value;
}

export async function hasOAuthBinding(
  provider: string,
  providerAccountId: string
): Promise<boolean> {
  const db = getDb();
  const row = await db
    .select({ userId: oauthAccounts.userId })
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, provider),
        eq(oauthAccounts.providerAccountId, providerAccountId)
      )
    )
    .get();
  return Boolean(row);
}

/**
 * Creates (or resets) the pending email-verification row for an OAuth identity that
 * just authenticated but has not yet completed email verification.
 */
export async function startPendingEmailVerification(params: {
  profile: OAuthProfile;
  providerName?: string | null;
  /** Invite reward inviter, already validated at callback time (nullable) */
  inviterId?: string | null;
  locale?: string;
}): Promise<string> {
  const db = getDb();
  const now = new Date();
  await db
    .delete(pendingEmailVerifications)
    .where(
      and(
        eq(pendingEmailVerifications.provider, params.profile.provider),
        eq(pendingEmailVerifications.providerAccountId, params.profile.providerAccountId)
      )
    )
    .run();

  const id = crypto.randomUUID();
  await db
    .insert(pendingEmailVerifications)
    .values({
      id,
      provider: params.profile.provider,
      providerAccountId: params.profile.providerAccountId,
      providerName: params.providerName ?? null,
      name: params.profile.name,
      username: params.profile.username,
      avatarUrl: params.profile.avatarUrl,
      oauthEmail: params.profile.email || null,
      inviterId: params.inviterId ?? null,
      locale: params.locale ?? 'en',
      expiresAt: new Date(now.getTime() + PENDING_COLLECT_TTL_MS),
      createdAt: now
    })
    .run();
  return id;
}

export async function getPendingEmailVerification(
  pendingId: string
): Promise<PendingEmailVerification | null> {
  const db = getDb();
  const row = await db
    .select()
    .from(pendingEmailVerifications)
    .where(eq(pendingEmailVerifications.id, pendingId))
    .get();
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  return row;
}

export type SubmitVerificationEmailResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'not_found' | 'expired' | 'invalid_email' | 'send_failed' };

/**
 * Stores the user-submitted email on the pending row and emails a 6-digit code.
 * The submitted email does NOT have to match the OAuth-provided email — account
 * identity relies on the OAuth binding, and email ownership is proven via the code.
 */
export async function submitVerificationEmail(
  pendingId: string,
  rawEmail: string
): Promise<SubmitVerificationEmailResult> {
  const db = getDb();
  const row = await db
    .select()
    .from(pendingEmailVerifications)
    .where(eq(pendingEmailVerifications.id, pendingId))
    .get();
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, reason: 'expired' };

  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, reason: 'invalid_email' };
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await db
    .update(pendingEmailVerifications)
    .set({
      email,
      codeHash: sha256Hex(code),
      attempts: 0,
      expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS)
    })
    .where(eq(pendingEmailVerifications.id, pendingId))
    .run();

  const tpl = await buildEmailVerificationEmail({
    name: row.name,
    code,
    providerName: row.providerName || row.provider
  });
  const result = await sendMail({ to: email, template: 'email_verification', ...tpl });
  if (result.status === 'failed') {
    return { ok: false, reason: 'send_failed' };
  }
  return { ok: true, email };
}

export type ConfirmEmailVerificationResult =
  | {
      ok: true;
      user: User;
      isNewUser: boolean;
      providerName: string | null;
      rewards?: { initialQuota: number; inviteReward: number; signupBonus: number };
    }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'expired'
        | 'no_email'
        | 'invalid_code'
        | 'too_many_attempts'
        | 'banned'
        | 'invite_required'
        | 'binding_conflict';
    };

/**
 * Completes the OAuth registration/login after the email code has been verified:
 * - Email belongs to an existing local account → bind this OAuth identity to it.
 * - Otherwise → create the account with the verified email (invite + channel rewards apply).
 */
export async function confirmEmailVerification(
  pendingId: string,
  rawCode: string,
  opts?: { ipAddress?: string }
): Promise<ConfirmEmailVerificationResult> {
  const db = getDb();
  const row = await db
    .select()
    .from(pendingEmailVerifications)
    .where(eq(pendingEmailVerifications.id, pendingId))
    .get();
  if (!row) return { ok: false, reason: 'not_found' };
  if (!row.email || !row.codeHash) return { ok: false, reason: 'no_email' };
  if (row.expiresAt.getTime() < Date.now()) {
    await db
      .delete(pendingEmailVerifications)
      .where(eq(pendingEmailVerifications.id, pendingId))
      .run();
    return { ok: false, reason: 'expired' };
  }
  if (row.attempts >= MAX_EMAIL_VERIFY_ATTEMPTS) {
    await db
      .delete(pendingEmailVerifications)
      .where(eq(pendingEmailVerifications.id, pendingId))
      .run();
    return { ok: false, reason: 'too_many_attempts' };
  }

  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code) || sha256Hex(code) !== row.codeHash) {
    await db
      .update(pendingEmailVerifications)
      .set({ attempts: row.attempts + 1 })
      .where(eq(pendingEmailVerifications.id, pendingId))
      .run();
    return { ok: false, reason: 'invalid_code' };
  }

  await db
    .delete(pendingEmailVerifications)
    .where(eq(pendingEmailVerifications.id, pendingId))
    .run();

  ensureEventListenersRegistered();
  const now = new Date();

  const profile: OAuthProfile = {
    provider: row.provider,
    providerAccountId: row.providerAccountId,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    username: row.username
  };

  // Email belongs to an existing local account → bind this OAuth identity to it
  const existingByEmail = await db.select().from(users).where(eq(users.email, row.email)).get();
  if (existingByEmail) {
    if (existingByEmail.bannedAt) return { ok: false, reason: 'banned' };
    try {
      await bindOAuthAccountToUser({ userId: existingByEmail.id, profile });
    } catch {
      return { ok: false, reason: 'binding_conflict' };
    }
    const bound = (await db.select().from(users).where(eq(users.id, existingByEmail.id)).get())!;
    await db
      .update(users)
      .set({ lastLoginIp: opts?.ipAddress ?? null, lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, bound.id))
      .run();
    return { ok: true, user: bound, isNewUser: false, providerName: row.providerName };
  }

  // Brand-new registration → invite + channel signup rewards apply
  const inviteEnabled = await getSettingBool('invite.enabled');
  const rewardQuota = inviteEnabled ? await getSettingInt('invite.rewardQuota', 1) : 0;
  const inviteOnlyMode = await getSettingBool('invite.onlyMode');

  let inviter: User | null = null;
  if (row.inviterId) {
    const found = await db.select().from(users).where(eq(users.id, row.inviterId)).get();
    if (found && !found.bannedAt) inviter = found;
  }
  if (inviteOnlyMode && !inviter) return { ok: false, reason: 'invite_required' };

  const { user, rewards } = await registerNewOAuthUser({
    profile,
    email: row.email,
    inviter,
    inviteEnabled,
    rewardQuota,
    locale: row.locale ?? undefined,
    ipAddress: opts?.ipAddress,
    now
  });

  return { ok: true, user, isNewUser: true, providerName: row.providerName, rewards };
}
