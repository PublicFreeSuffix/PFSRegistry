import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  clearSessionCookie,
  destroySessionByToken,
  SESSION_COOKIE_NAME
} from '@/core/auth/session';

export async function POST() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  await destroySessionByToken(token);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
