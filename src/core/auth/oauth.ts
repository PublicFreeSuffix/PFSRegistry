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
    const clientId =
      getSetting('oauth.github.clientId') || process.env.GITHUB_CLIENT_ID || '';
    const clientSecret =
      getSetting('oauth.github.clientSecret') || process.env.GITHUB_CLIENT_SECRET || '';
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }
  const clientId =
    getSetting('oauth.google.clientId') || process.env.GOOGLE_CLIENT_ID || '';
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
        emails.find((e) => e.primary && e.verified) ??
        emails.find((e) => e.verified) ??
        emails[0];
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
      username: ghUser.login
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
    public readonly code: 'banned' | 'invite_required' | 'oauth_failed',
    message: string
  ) {
    super(message);
    this.name = 'OAuthSignInError';
  }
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
}): Promise<{ user: User; isNewUser: boolean }> {
  ensureEventListenersRegistered();
  const db = getDb();
  const now = new Date();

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
    return { user: existingBinding.user, isNewUser: false };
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
    db.insert(oauthAccounts)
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
    return { user: existingByEmail, isNewUser: false };
  }

  // 3. New user registration — check invite-only mode and resolve inviter
  const inviteEnabled = getSettingBool('invite.enabled');
  const inviteOnlyMode = getSettingBool('invite.onlyMode');
  const initialQuota = getSettingInt('quota.initialPerUser', 2);
  const rewardQuota = inviteEnabled ? getSettingInt('invite.rewardQuota', 1) : 0;

  const normalizedInvite = params.inviteCode?.trim().toUpperCase() || '';
  let inviter: User | null = null;
  if (normalizedInvite) {
    const found = db
      .select()
      .from(users)
      .where(eq(users.inviteCode, normalizedInvite))
      .get();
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

  return { user: createdUser, isNewUser: true };
}
