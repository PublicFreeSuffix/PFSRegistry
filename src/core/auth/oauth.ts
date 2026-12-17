import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts, referrals, users, type User } from '@/db/schema';
import { generateInviteCode } from '@/core/crypto/secrets';
import { eventBus } from '@/core/events/bus';
import { ensureEventListenersRegistered } from '@/core/events/listeners';
import { getSetting, getSettingBool, getSettingInt } from '@/services/settings';

export type OAuthProvider = 'github' | 'google';

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
}

export function getOAuthProviderConfig(provider: OAuthProvider): OAuthProviderConfig | null {
  if (provider === 'github') {
    const clientId = getSetting('oauth.github.clientId') || process.env.GITHUB_CLIENT_ID || '';
    const clientSecret =
      getSetting('oauth.github.clientSecret') || process.env.GITHUB_CLIENT_SECRET || '';
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }
  const clientId = getSetting('oauth.google.clientId') || process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret =
    getSetting('oauth.google.clientSecret') || process.env.GOOGLE_CLIENT_SECRET || '';
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function buildOAuthAuthorizeUrl(params: {
  provider: OAuthProvider;
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  if (params.provider === 'github') {
    const qs = new URLSearchParams({
      client_id: params.clientId,
      redirect_uri: params.redirectUri,
      scope: 'read:user user:email',
      state: params.state
    });
    return `https://github.com/login/oauth/authorize?${qs.toString()}`;
  }
  const qs = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: params.state,
    prompt: 'select_account'
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`;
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

export function isUserGithubVerificationSatisfied(user: User, now: Date = new Date()): boolean {
  if (!getSettingBool('auth.requireGithubVerify')) return true;
  if (user.role === 'admin') return true;
  if (!user.githubVerifiedAt) return false;
  const minMonths = getSettingInt('auth.githubMinAgeMonths', 0);
  if (minMonths > 0) {
    return checkGithubAccountAge(user.githubCreatedAt, minMonths, now).eligible;
  }
  return true;
}

export async function exchangeOAuthCodeForProfile(params: {
  provider: OAuthProvider;
  code: string;
  redirectUri: string;
  config: OAuthProviderConfig;
}): Promise<OAuthProfile> {
  if (params.provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: params.config.clientId,
        client_secret: params.config.clientSecret,
        code: params.code,
        redirect_uri: params.redirectUri
      })
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenData.access_token) {
      throw new Error(tokenData.error || 'GitHub token exchange failed');
    }

    const headers = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PFSRegistry'
    };

    const userRes = await fetch('https://api.github.com/user', { headers });
    const ghUser = (await userRes.json()) as {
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
      provider: 'github',
      providerAccountId: String(ghUser.id),
      email: email.trim().toLowerCase(),
      name: ghUser.name?.trim() || ghUser.login,
      avatarUrl: ghUser.avatar_url ?? null,
      username: ghUser.login,
      createdAt: ghUser.created_at ?? null
    };
  }

  // Google OAuth 2.0
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: params.config.clientId,
      client_secret: params.config.clientSecret,
      code: params.code,
      grant_type: 'authorization_code',
      redirect_uri: params.redirectUri
    })
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenData.access_token) {
    throw new Error(tokenData.error || 'Google token exchange failed');
  }

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });
  const gUser = (await profileRes.json()) as {
    sub: string;
    email?: string;
    name?: string;
    picture?: string;
  };

  if (!gUser.sub || !gUser.email) {
    throw new Error('Google account did not return an email address');
  }

  return {
    provider: 'google',
    providerAccountId: gUser.sub,
    email: gUser.email.trim().toLowerCase(),
    name: gUser.name?.trim() || gUser.email.split('@')[0] || 'User',
    avatarUrl: gUser.picture ?? null,
    username: null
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
export function linkAndVerifyGithubForUser(params: {
  userId: string;
  profile: OAuthProfile;
  now?: Date;
}): User {
  if (params.profile.provider !== 'github') {
    throw new OAuthSignInError('oauth_failed', 'GitHub OAuth profile is required');
  }
  const db = getDb();
  const now = params.now ?? new Date();
  const user = db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!user) {
    throw new OAuthSignInError('oauth_failed', 'Target user not found');
  }
  if (user.bannedAt) {
    throw new OAuthSignInError('banned', 'Account is banned');
  }

  // Strict 1:1 check A: Is this GitHub account already linked to ANOTHER user in oauth_accounts?
  const existingOauth = db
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

  // Strict 1:1 check B: Is this GitHub account already recorded on ANOTHER user row?
  const existingUserByGh = db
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

  // Strict 1:1 check C: Does this user already have a DIFFERENT GitHub account linked?
  if (user.githubAccountId && user.githubAccountId !== params.profile.providerAccountId) {
    throw new OAuthSignInError(
      'github_already_linked',
      'Your account is already bound to a different GitHub account.'
    );
  }

  // Minimum GitHub account age check
  const minMonths = getSettingInt('auth.githubMinAgeMonths', 0);
  const ageCheck = checkGithubAccountAge(params.profile.createdAt, minMonths, now);
  if (!ageCheck.eligible) {
    throw new OAuthSignInError(
      'github_account_too_new',
      `Your GitHub account must be at least ${minMonths} month(s) old to complete verification.`
    );
  }

  const ghCreatedAt = params.profile.createdAt ? new Date(params.profile.createdAt) : null;

  db.transaction((tx) => {
    if (!existingOauth) {
      tx.insert(oauthAccounts)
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
    }

    tx.update(users)
      .set({
        githubAccountId: params.profile.providerAccountId,
        githubUsername: params.profile.username,
        githubCreatedAt: ghCreatedAt && !Number.isNaN(ghCreatedAt.getTime()) ? ghCreatedAt : null,
        githubVerifiedAt: now,
        updatedAt: now
      })
      .where(eq(users.id, user.id))
      .run();
  });

  return db.select().from(users).where(eq(users.id, user.id)).get()!;
}

/**
 * Finds or creates a user from an OAuth profile.
 * Enforces:
 * - Banned users cannot log in.
 * - Invite-only registration mode for new users.
 * - Referral bonus quota (+inviteRewardQuota to both inviter & invitee) when invite system is enabled.
 */
export async function completeOAuthSignIn(params: {
  profile: OAuthProfile;
  inviteCode?: string | null;
  ipAddress?: string;
  locale?: string;
}): Promise<{ user: User; isNewUser: boolean; needsGithubVerification: boolean }> {
  ensureEventListenersRegistered();
  const db = getDb();
  const now = new Date();
  const requireGhVerify = getSettingBool('auth.requireGithubVerify');
  const minGhMonths = getSettingInt('auth.githubMinAgeMonths', 0);
  const ghCreatedDate =
    params.profile.provider === 'github' && params.profile.createdAt
      ? new Date(params.profile.createdAt)
      : null;
  const validGhCreatedDate =
    ghCreatedDate && !Number.isNaN(ghCreatedDate.getTime()) ? ghCreatedDate : null;

  // Enforce GitHub minimum account age upfront for direct GitHub sign-ins when verification is required
  if (params.profile.provider === 'github' && requireGhVerify && minGhMonths > 0) {
    const ageCheck = checkGithubAccountAge(validGhCreatedDate, minGhMonths, now);
    if (!ageCheck.eligible) {
      throw new OAuthSignInError(
        'github_account_too_new',
        `Your GitHub account must be at least ${minGhMonths} month(s) old to sign in.`
      );
    }
  }

  // 1. Check existing OAuth binding
  const existingBinding = db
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
      db.update(users)
        .set({
          githubAccountId: params.profile.providerAccountId,
          githubUsername: params.profile.username,
          ...(validGhCreatedDate ? { githubCreatedAt: validGhCreatedDate } : {}),
          githubVerifiedAt: existingBinding.user.githubVerifiedAt ?? now,
          updatedAt: now
        })
        .where(eq(users.id, existingBinding.user.id))
        .run();
      finalUser = db.select().from(users).where(eq(users.id, existingBinding.user.id)).get()!;
    }
    return {
      user: finalUser,
      isNewUser: false,
      needsGithubVerification: !isUserGithubVerificationSatisfied(finalUser, now)
    };
  }

  // 2. Check existing user by email (links second OAuth provider or admin email)
  const existingByEmail = db
    .select()
    .from(users)
    .where(eq(users.email, params.profile.email))
    .get();

  if (existingByEmail) {
    if (existingByEmail.bannedAt) {
      throw new OAuthSignInError('banned', 'Account is banned');
    }
    if (params.profile.provider === 'github') {
      // Enforce strict 1:1 GitHub binding
      if (
        existingByEmail.githubAccountId &&
        existingByEmail.githubAccountId !== params.profile.providerAccountId
      ) {
        throw new OAuthSignInError(
          'github_already_linked',
          'This email account is already linked to a different GitHub account.'
        );
      }
      const otherGhOwner = db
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

    db.transaction((tx) => {
      tx.insert(oauthAccounts)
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

      if (params.profile.provider === 'github') {
        tx.update(users)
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
    });

    const refreshed = db.select().from(users).where(eq(users.id, existingByEmail.id)).get()!;
    return {
      user: refreshed,
      isNewUser: false,
      needsGithubVerification: !isUserGithubVerificationSatisfied(refreshed, now)
    };
  }

  // 3. New user registration — check invite-only mode and resolve inviter
  const inviteEnabled = getSettingBool('invite.enabled');
  const inviteOnlyMode = getSettingBool('invite.onlyMode');
  const initialQuota = getSettingInt('quota.initialPerUser', 2);
  const rewardQuota = inviteEnabled ? getSettingInt('invite.rewardQuota', 1) : 0;

  const normalizedInvite = params.inviteCode?.trim().toUpperCase() || '';
  let inviter: User | null = null;
  if (normalizedInvite) {
    const found = db.select().from(users).where(eq(users.inviteCode, normalizedInvite)).get();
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

  const newUserId = crypto.randomUUID();
  const bonusForInvitee = inviter && inviteEnabled ? rewardQuota : 0;
  const finalInitialQuota = initialQuota + bonusForInvitee;

  // Generate unique invite code
  let newInviteCode = generateInviteCode(8);
  while (db.select().from(users).where(eq(users.inviteCode, newInviteCode)).get()) {
    newInviteCode = generateInviteCode(8);
  }

  db.transaction((tx) => {
    tx.insert(users)
      .values({
        id: newUserId,
        email: params.profile.email,
        name: params.profile.name,
        avatarUrl: params.profile.avatarUrl,
        role: 'user',
        domainQuota: finalInitialQuota,
        inviteCode: newInviteCode,
        invitedById: inviter?.id ?? null,
        locale: params.locale ?? 'en',
        ...(params.profile.provider === 'github'
          ? {
              githubAccountId: params.profile.providerAccountId,
              githubUsername: params.profile.username,
              githubCreatedAt: validGhCreatedDate,
              githubVerifiedAt: now
            }
          : {}),
        lastLoginIp: params.ipAddress ?? null,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now
      })
      .run();

    tx.insert(oauthAccounts)
      .values({
        id: crypto.randomUUID(),
        userId: newUserId,
        provider: params.profile.provider,
        providerAccountId: params.profile.providerAccountId,
        providerEmail: params.profile.email,
        providerUsername: params.profile.username,
        createdAt: now
      })
      .run();

    if (inviter && inviteEnabled && rewardQuota > 0) {
      tx.update(users)
        .set({
          domainQuota: sql`${users.domainQuota} + ${rewardQuota}`,
          updatedAt: now
        })
        .where(eq(users.id, inviter.id))
        .run();

      tx.insert(referrals)
        .values({
          id: crypto.randomUUID(),
          inviterId: inviter.id,
          inviteeId: newUserId,
          inviterReward: rewardQuota,
          inviteeReward: rewardQuota,
          createdAt: now
        })
        .run();
    }
  });

  const createdUser = db.select().from(users).where(eq(users.id, newUserId)).get()!;

  await eventBus.emit('user.registered', {
    userId: createdUser.id,
    email: createdUser.email,
    name: createdUser.name,
    quota: createdUser.domainQuota,
    provider: params.profile.provider,
    ipAddress: params.ipAddress
  });

  if (inviter && inviteEnabled && rewardQuota > 0) {
    const refreshedInviter = db.select().from(users).where(eq(users.id, inviter.id)).get();
    await eventBus.emit('referral.completed', {
      inviterId: inviter.id,
      inviterEmail: inviter.email,
      inviterName: inviter.name,
      inviterNewQuota: refreshedInviter?.domainQuota ?? inviter.domainQuota + rewardQuota,
      inviteeId: createdUser.id,
      inviteeEmail: createdUser.email,
      inviteeName: createdUser.name,
      inviteeNewQuota: createdUser.domainQuota,
      rewardQuota
    });
  }

  return {
    user: createdUser,
    isNewUser: true,
    needsGithubVerification: !isUserGithubVerificationSatisfied(createdUser, now)
  };
}
