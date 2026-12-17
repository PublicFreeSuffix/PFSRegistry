import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  bindOAuthAccountToUser,
  completeOAuthSignIn,
  exchangeOAuthCodeForProfile,
  linkAndVerifyGithubForUser,
  OAuthSignInError,
  PENDING_GH_VERIFY_COOKIE,
  signPendingGithubVerifyToken,
  verifyPendingGithubVerifyToken
} from '@/core/auth/oauth';
import { resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { createSessionForUser, getCurrentSessionUser, setSessionCookie } from '@/core/auth/session';
import { clientIp } from '@/core/net/real-ip';
import { LOCALE_COOKIE_NAME } from '@/core/i18n/types';

export const dynamic = 'force-dynamic';

function resolveOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(req.url).origin;
}

export async function GET(req: Request, context: { params: Promise<{ provider: string }> }) {
  const origin = resolveOrigin(req);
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
  const errorRedirectBase = isBindMode
    ? '/admin'
    : isVerifyMode
      ? '/auth/verify-github'
      : '/auth/signin';

  if (!code || !state || !expectedState || state !== expectedState) {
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
        new URL(`/admin?tab=settings&bound=${encodeURIComponent(provider.name)}`, origin)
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

    const { user, needsGithubVerification } = await completeOAuthSignIn({
      profile: provider.kind === 'github' ? { ...profile, provider: 'github' } : profile,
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
  } catch (err) {
    if (err instanceof OAuthSignInError) {
      return NextResponse.redirect(new URL(`${errorRedirectBase}?error=${err.code}`, origin));
    }
    console.error('[oauth] Callback failed:', err);
    return NextResponse.redirect(new URL(`${errorRedirectBase}?error=oauth_failed`, origin));
  }
}
