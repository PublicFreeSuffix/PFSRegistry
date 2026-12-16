import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isSupportedLocale, LOCALE_COOKIE_NAME } from '@/core/i18n';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { locale?: string };
  if (!isSupportedLocale(body.locale)) {
    return NextResponse.json({ error: 'Unsupported locale' }, { status: 400 });
  }
  const store = await cookies();
  store.set(LOCALE_COOKIE_NAME, body.locale, {
    httpOnly: false,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 365 * 24 * 60 * 60
  });
  return NextResponse.json({ ok: true, locale: body.locale });
}
