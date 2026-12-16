import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  completeOAuthSignIn,
  exchangeOAuthCodeForProfile,
  getOAuthProviderConfig,
  OAuthSignInError,
  type OAuthProvider
} from '@/core/auth/oauth';
import { createSessionForUser, setSessionCookie } from '@/core/auth/session';
import { clientIp } from '@/core/net/real-ip';
import { LOCALE_COOKIE_NAME } from '@/core/i18n/types';

export const dynamic = 'force-dynamic';

function resolveOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(req.url).origin;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const origin = resolveOrigin(req);
  const { provider: rawProvider } = await context.params;
  if (rawProvider !== 'github' && rawProvider !== 'google') {
    return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
  }
  const provider: OAuthProvider = rawProvider;

  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieStore = await cookies();
  const expectedState = cookieStore.get('pfs_oauth_state')?.value;
  cookieStore.delete('pfs_oauth_state');

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
  }

  const config = getOAuthProviderConfig(provider);
  if (!config) {
    return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
  }

  try {
    const redirectUri = `${origin}/api/auth/callback/${provider}`;
    const profile = await exchangeOAuthCodeForProfile({
      provider,
      code,
      redirectUri,
      config
    });

    const inviteCode = cookieStore.get('pfs_ref')?.value || null;
    const locale = cookieStore.get(LOCALE_COOKIE_NAME)?.value || 'en';
    const ipAddress = clientIp(req);

    const { user } = await completeOAuthSignIn({
      profile,
      inviteCode,
      ipAddress,
      locale
    });

    cookieStore.delete('pfs_ref');

    const { token, expiresAt } = createSessionForUser({
      userId: user.id,
      ipAddress,
      userAgent: req.headers.get('user-agent') ?? undefined
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.redirect(new URL('/', origin));
  } catch (err) {
    if (err instanceof OAuthSignInError) {
      return NextResponse.redirect(new URL(`/auth/signin?error=${err.code}`, origin));
    }
    console.error('[oauth] Callback failed:', err);
    return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
  }
}
