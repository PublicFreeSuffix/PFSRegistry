import crypto from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/db';
import { apiTokens, users, type ApiToken, type User } from '@/db/schema';
import { generateToken, sha256Hex } from '@/core/crypto/secrets';
import { ApiError } from '@/core/auth/guards';

export const API_TOKEN_PREFIX = 'pfr_';

function displayPrefix(token: string): string {
  return `${token.slice(0, 12)}…`;
}

/**
 * Creates a personal API token. The plaintext token is returned exactly once —
 * only its SHA-256 hash is persisted.
 */
export function createApiToken(params: { userId: string; name?: string }): {
  token: string;
  record: ApiToken;
} {
  const db = getDb();
  const owner = db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!owner) throw new ApiError('User not found', 404, 'user_not_found');
  if (owner.bannedAt) {
    throw new ApiError('Cannot create an API token for a banned user', 403, 'account_banned');
  }

  const token = `${API_TOKEN_PREFIX}${generateToken(24)}`;
  const id = crypto.randomUUID();
  const now = new Date();

  db.insert(apiTokens)
    .values({
      id,
      userId: params.userId,
      name: params.name?.trim().slice(0, 80) || 'API Token',
      tokenHash: sha256Hex(token),
      tokenPrefix: displayPrefix(token),
      createdAt: now
    })
    .run();

  const record = db.select().from(apiTokens).where(eq(apiTokens.id, id)).get()!;
  return { token, record };
}

export function listApiTokens(userId: string): ApiToken[] {
  const db = getDb();
  return db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(desc(apiTokens.createdAt))
    .all();
}

export function revokeApiToken(params: { userId: string; tokenId: string }): void {
  const db = getDb();
  const result = db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, params.tokenId), eq(apiTokens.userId, params.userId)))
    .run();
  if (result.changes === 0) {
    throw new ApiError('API token not found', 404, 'token_not_found');
  }
}

/**
 * Resolves a Bearer token to its owning user. Returns null when the token is
 * unknown or revoked; banned accounts are rejected by requireUser afterwards
 * (and their tokens are deleted here as well, mirroring session behavior).
 */
export function authenticateApiToken(rawToken: string): User | null {
  const db = getDb();
  const tokenHash = sha256Hex(rawToken);

  const row = db
    .select({ tokenId: apiTokens.id, user: users })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(and(eq(apiTokens.tokenHash, tokenHash), isNull(apiTokens.revokedAt)))
    .get();

  if (!row) return null;

  if (row.user.bannedAt) {
    // Ban enforcement: revoke every token of a banned account immediately
    db.delete(apiTokens).where(eq(apiTokens.userId, row.user.id)).run();
    return null;
  }

  db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.tokenId)).run();

  return row.user;
}
