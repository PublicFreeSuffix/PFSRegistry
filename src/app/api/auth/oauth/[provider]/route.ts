import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { generateToken } from '@/core/crypto/secrets';
import {
  buildOAuthAuthorizeUrl,
  getOAuthProviderConfig,
  type OAuthProvider
} from '@/core/auth/oauth';
import { checkRequestRateLimit } from '@/core/net/rate-limit';

export const dynamic = 'force-dynamic';

function resolveOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const url = new URL(req.url);
  return url.origin;
}

export async function GET(req: Request, context: { params: Promise<{ provider: string }> }) {
  const rl = checkRequestRateLimit(req, 'auth.oauth');
  if (!rl.allowed) {
    return NextResponse.redirect(new URL('/auth/signin?error=rate_limited', resolveOrigin(req)));
  }

  const { provider: rawProvider } = await context.params;
  if (rawProvider !== 'github' && rawProvider !== 'google') {
    return NextResponse.json({ error: 'Unsupported OAuth provider' }, { status: 400 });
  }
  const provider: OAuthProvider = rawProvider;

  const config = getOAuthProviderConfig(provider);
  const origin = resolveOrigin(req);
  if (!config) {
    return NextResponse.redirect(new URL(`/auth/signin?error=provider_not_configured`, origin));
  }

  const url = new URL(req.url);
  const inviteCode = url.searchParams.get('ref')?.trim().toUpperCase() || '';
  const mode =
    url.searchParams.get('mode') === 'verify' && provider === 'github' ? 'verify' : 'login';
  const state = generateToken(24);
  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  const cookieStore = await cookies();
  cookieStore.set('pfs_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600
  });

  if (mode === 'verify') {
    cookieStore.set('pfs_oauth_mode', 'verify', {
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
    clientId: config.clientId,
    redirectUri,
    state
  });

  return NextResponse.redirect(authorizeUrl);
}
