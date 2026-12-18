import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import {
  bindOAuthAccountToUser,
  checkGithubAccountAge,
  completeOAuthSignIn,
  EMAIL_VERIFY_COOKIE,
  exchangeOAuthCodeForProfile,
  hasOAuthBinding,
  linkAndVerifyGithubForUser,
  OAuthSignInError,
  PENDING_GH_VERIFY_COOKIE,
  signPendingGithubVerifyToken,
  signStateToken,
  startPendingEmailVerification,
  verifyPendingGithubVerifyToken
} from '@/core/auth/oauth';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { getResolvedPublicAppUrl, getSetting, getSettingBool } from '@/services/settings';
import { createSessionForUser, getCurrentSessionUser, setSessionCookie } from '@/core/auth/session';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import { LOCALE_COOKIE_NAME } from '@/core/i18n/types';

export const dynamic = 'force-dynamic';

async function resolveOrigin(req: Request): Promise<string> {
  return getResolvedPublicAppUrl(new URL(req.url).origin);
}

export async function GET(req: Request, context: { params: Promise<{ provider: string }> }) {
  const origin = await resolveOrigin(req);
  const { provider: rawProvider } = await context.params;
  const provider = await resolveOAuthProviderBySlug(rawProvider);
  if (!provider) {
    return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
  }

  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieStore = await cookies();
  const expectedState = cookieStore.get('pfs_oauth_state')?.value;
  const oauthMode = cookieStore.get('pfs_oauth_mode')?.value;
  const codeVerifier = cookieStore.get('pfs_oauth_pkce')?.value;
  cookieStore.delete('pfs_oauth_state');
  cookieStore.delete('pfs_oauth_mode');
  cookieStore.delete('pfs_oauth_pkce');

  const isVerifyMode = oauthMode === 'verify' && provider.kind === 'github';
  const isBindMode = oauthMode === 'bind';
  const bindRedirectCookie = cookieStore.get('pfs_oauth_bind_redirect')?.value || '/admin';
  const bindRedirectTarget = bindRedirectCookie === '/settings' ? '/settings' : '/admin';
  cookieStore.delete('pfs_oauth_state');
  cookieStore.delete('pfs_oauth_mode');
  cookieStore.delete('pfs_oauth_pkce');
  cookieStore.delete('pfs_oauth_bind_redirect');

  const errorRedirectBase = isBindMode
    ? bindRedirectTarget
    : isVerifyMode
      ? '/auth/verify-github'
      : '/auth/signin';

  if (!code || !state || !expectedState || state !== expectedState) {
    // Record state-mismatch failures so admins can diagnose channel-specific OAuth problems
    await recordAuditLog({
      action: 'oauth.callback_failed',
      targetType: 'oauth_provider',
      targetId: rawProvider,
      ipAddress: clientIp(req),
      metadata: {
        provider: rawProvider,
        reason: 'state_mismatch',
        hasCode: Boolean(code),
        hasState: Boolean(state),
        hadStateCookie: Boolean(expectedState)
      }
    });
    return NextResponse.redirect(new URL(`${errorRedirectBase}?error=oauth_failed`, origin));
  }

  try {
    const redirectUri = `${origin}/api/auth/callback/${provider.slug}`;
    const profile = await exchangeOAuthCodeForProfile({
      provider,
      code,
      redirectUri,
      codeVerifier
    });
    const ipAddress = clientIp(req);

    // Account OAuth binding flow (e.g. Admin linking SEUS/GitHub/Google/OIDC for one-click login)
    if (isBindMode) {
      const currentUser = await getCurrentSessionUser();
      if (!currentUser) {
        return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
      }
      await bindOAuthAccountToUser({
        userId: currentUser.id,
        profile: provider.kind === 'github' ? { ...profile, provider: 'github' } : profile
      });
      return NextResponse.redirect(
        new URL(
          bindRedirectTarget === '/settings'
            ? `/settings?bound=${encodeURIComponent(provider.name)}`
            : `/admin?tab=settings&bound=${encodeURIComponent(provider.name)}`,
          origin
        )
      );
    }

    // Supplementary GitHub developer verification flow (for SEUS/Google/custom OAuth users)
    if (isVerifyMode) {
      const pendingToken = cookieStore.get(PENDING_GH_VERIFY_COOKIE)?.value;
      let targetUserId = verifyPendingGithubVerifyToken(pendingToken);
      if (!targetUserId) {
        const existingSessionUser = await getCurrentSessionUser().catch(() => null);
        targetUserId = existingSessionUser?.id ?? null;
      }
      if (!targetUserId) {
        return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
      }

      const verifiedUser = await linkAndVerifyGithubForUser({
        userId: targetUserId,
        profile: { ...profile, provider: 'github' }
      });

      cookieStore.delete(PENDING_GH_VERIFY_COOKIE);

      const { token, expiresAt } = await createSessionForUser({
        userId: verifiedUser.id,
        ipAddress,
        userAgent: req.headers.get('user-agent') ?? undefined
      });
      await setSessionCookie(token, expiresAt);

      return NextResponse.redirect(new URL('/', origin));
    }

    // Standard OAuth sign-in flow
    const inviteCode = cookieStore.get('pfs_ref')?.value || null;
    const locale = cookieStore.get(LOCALE_COOKIE_NAME)?.value || 'en';

    // Returning users with an existing (provider, account) binding sign in directly —
    // mandatory email verification only applies to NEW registrations.
    if (await hasOAuthBinding(profile.provider, profile.providerAccountId)) {
      const { user, needsGithubVerification } = await completeOAuthSignIn({
        profile,
        inviteCode,
        ipAddress,
        locale
      });

      cookieStore.delete('pfs_ref');

      if (needsGithubVerification) {
        cookieStore.set(PENDING_GH_VERIFY_COOKIE, signPendingGithubVerifyToken(user.id), {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge: 900
        });
        return NextResponse.redirect(new URL('/auth/verify-github', origin));
      }

      cookieStore.delete(PENDING_GH_VERIFY_COOKIE);

      const { token, expiresAt } = await createSessionForUser({
        userId: user.id,
        ipAddress,
        userAgent: req.headers.get('user-agent') ?? undefined
      });
      await setSessionCookie(token, expiresAt);
      return NextResponse.redirect(new URL('/', origin));
    }

    // New registration: resolve + validate the invite reward up front
    const db = getDb();
    const inviteEnabled = await getSettingBool('invite.enabled');
    const inviteOnlyMode = await getSettingBool('invite.onlyMode');
    let inviterId: string | null = null;
    if (inviteCode) {
      const normalized = inviteCode.trim().toUpperCase();
      if (normalized) {
        const found = await db
          .select({ id: users.id, bannedAt: users.bannedAt })
          .from(users)
          .where(eq(users.inviteCode, normalized))
          .get();
        if (found && !found.bannedAt) inviterId = found.id;
      }
    }
    if (inviteOnlyMode && !inviterId) {
      cookieStore.delete('pfs_ref');
      return NextResponse.redirect(new URL('/auth/signin?error=invite_required', origin));
    }

    // Enforce the GitHub minimum account age before starting the email flow
    if (profile.provider === 'github') {
      const requireGhVerify = await getSettingBool('auth.requireGithubVerify');
      const minGhMonths = Number((await getSetting('auth.githubMinAgeMonths')) || 0);
      if (requireGhVerify && minGhMonths > 0) {
        const ageCheck = checkGithubAccountAge(profile.createdAt, minGhMonths);
        if (!ageCheck.eligible) {
          cookieStore.delete('pfs_ref');
          return NextResponse.redirect(
            new URL('/auth/signin?error=github_account_too_new', origin)
          );
        }
      }
    }

    // All new registrations must submit + verify an email before the account is created
    const pendingId = await startPendingEmailVerification({
      profile,
      providerName: provider.name,
      inviterId,
      locale
    });
    cookieStore.set(EMAIL_VERIFY_COOKIE, signStateToken(pendingId), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 900
    });
    cookieStore.delete('pfs_ref');

    return NextResponse.redirect(
      new URL(`/auth/verify-email?provider=${encodeURIComponent(provider.name)}`, origin)
    );
  } catch (err) {
    if (err instanceof OAuthSignInError) {
      return NextResponse.redirect(new URL(`${errorRedirectBase}?error=${err.code}`, origin));
    }
    // Record unexpected failures (token exchange errors, missing email claims, upstream
    // 4xx/5xx, ...) into the audit log so channel-specific problems are diagnosable.
    const detail =
      err instanceof Error
        ? `${err.name}: ${err.message}`.slice(0, 500)
        : String(err).slice(0, 500);
    console.error('[oauth] Callback failed:', err);
    await recordAuditLog({
      action: 'oauth.callback_failed',
      targetType: 'oauth_provider',
      targetId: rawProvider,
      ipAddress: clientIp(req),
      metadata: { provider: rawProvider, error: detail }
    });
    return NextResponse.redirect(new URL(`${errorRedirectBase}?error=oauth_failed`, origin));
  }
}
