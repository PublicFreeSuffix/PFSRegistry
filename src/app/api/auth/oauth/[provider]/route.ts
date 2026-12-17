import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { generateToken } from '@/core/crypto/secrets';
import { buildOAuthAuthorizeUrl, generatePkcePair } from '@/core/auth/oauth';
import { getCurrentSessionUser } from '@/core/auth/session';
import { resolveOAuthProviderBySlug } from '@/services/oauth-providers';
import { checkRequestRateLimit } from '@/core/net/rate-limit';

export const dynamic = 'force-dynamic';

function resolveOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const url = new URL(req.url);
  return url.origin;
}

export async function GET(req: Request, context: { params: Promise<{ provider: string }> }) {
  const origin = resolveOrigin(req);
  const rl = checkRequestRateLimit(req, 'auth.oauth');
  if (!rl.allowed) {
    return NextResponse.redirect(new URL('/auth/signin?error=rate_limited', origin));
  }

  const { provider: rawProvider } = await context.params;
  const provider = await resolveOAuthProviderBySlug(rawProvider);
  if (!provider) {
    return NextResponse.redirect(new URL('/auth/signin?error=provider_not_configured', origin));
  }

  const url = new URL(req.url);
  const inviteCode = url.searchParams.get('ref')?.trim().toUpperCase() || '';
  const rawMode = url.searchParams.get('mode');
  let mode: 'login' | 'verify' | 'bind' = 'login';
  if (rawMode === 'verify' && provider.kind === 'github') {
    mode = 'verify';
  } else if (rawMode === 'bind') {
    const currentUser = await getCurrentSessionUser();
    if (!currentUser) {
      return NextResponse.redirect(new URL('/auth/signin?error=oauth_failed', origin));
    }
    mode = 'bind';
  }
  const state = generateToken(24);
  const redirectUri = `${origin}/api/auth/callback/${provider.slug}`;

  const cookieStore = await cookies();
  cookieStore.set('pfs_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600
  });

  let codeChallenge: string | undefined;
  if (provider.usePkce) {
    const pkce = generatePkcePair();
    codeChallenge = pkce.codeChallenge;
    cookieStore.set('pfs_oauth_pkce', pkce.codeVerifier, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 600
    });
  } else {
    cookieStore.delete('pfs_oauth_pkce');
  }

  if (mode === 'verify' || mode === 'bind') {
    cookieStore.set('pfs_oauth_mode', mode, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 600
    });
  } else {
    cookieStore.delete('pfs_oauth_mode');
  }

  if (inviteCode) {
    cookieStore.set('pfs_ref', inviteCode, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 3600
    });
  }

  const authorizeUrl = buildOAuthAuthorizeUrl({
    provider,
    redirectUri,
    state,
    codeChallenge
  });

  return NextResponse.redirect(authorizeUrl);
}
