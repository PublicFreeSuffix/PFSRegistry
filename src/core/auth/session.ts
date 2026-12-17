import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt } from 'drizzle-orm';
import { getDb } from '@/db';
import { sessions, users, type User } from '@/db/schema';
import { generateToken, sha256Hex } from '@/core/crypto/secrets';

export const SESSION_COOKIE_NAME = 'pfs_session';
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export async function createSessionForUser(params: {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = generateToken(32);
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  await db
    .insert(sessions)
    .values({
      id: crypto.randomUUID(),
      userId: params.userId,
      tokenHash,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent?.slice(0, 255) ?? null,
      expiresAt,
      createdAt: now
    })
    .run();

  await db
    .update(users)
    .set({
      lastLoginIp: params.ipAddress ?? null,
      lastLoginAt: now,
      updatedAt: now
    })
    .where(eq(users.id, params.userId))
    .run();

  return { token, expiresAt };
}

export async function getUserBySessionToken(
  token: string | undefined | null
): Promise<User | null> {
  if (!token) return null;
  const db = getDb();
  const tokenHash = sha256Hex(token);
  const now = new Date();

  const row = await db
    .select({
      sessionId: sessions.id,
      user: users
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .get();

  if (!row) return null;

  // Enforce ban immediately: if banned, revoke session and deny access
  if (row.user.bannedAt) {
    await db.delete(sessions).where(eq(sessions.id, row.sessionId)).run();
    return null;
  }

  return row.user;
}

export async function destroySessionByToken(token: string | undefined | null): Promise<void> {
  if (!token) return;
  const db = getDb();
  await db
    .delete(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(token)))
    .run();
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(sessions).where(eq(sessions.userId, userId)).run();
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentSessionUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return getUserBySessionToken(token);
}
