import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const ref = request.nextUrl.searchParams.get('ref')?.trim().toUpperCase();
  const hasSession = Boolean(request.cookies.get('pfs_session')?.value);

  // When an unauthenticated visitor opens an invite link (/?ref=CODE),
  // redirect them straight to /auth/signin?ref=CODE with the invite code prefilled.
  if (ref && request.nextUrl.pathname === '/' && !hasSession) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = '/auth/signin';
    signInUrl.searchParams.set('ref', ref);
    const redirectRes = NextResponse.redirect(signInUrl);
    if (/^[A-Z0-9]{4,16}$/.test(ref)) {
      redirectRes.cookies.set('pfs_ref', ref, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 7 * 24 * 60 * 60
      });
    }
    return redirectRes;
  }

  const res = NextResponse.next();

  // Persist invite referral code from ?ref=CODE into an HttpOnly cookie
  if (ref && /^[A-Z0-9]{4,16}$/.test(ref)) {
    res.cookies.set('pfs_ref', ref, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60
    });
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|webmanifest)).*)',
    '/(api)(.*)'
  ]
};
