import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import type { User } from '@/db/schema';
import { RegistryDriverError } from '@/core/drivers/registry';
import { getCurrentSessionUser } from './session';
import { authenticateApiToken } from '@/services/api-tokens';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'bad_request',
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Resolves a Bearer personal API token (`Authorization: Bearer pfr_…`) to its
 * user. Returns null when the header is absent or the token is unknown.
 */
export function getUserFromBearerToken(req: Request | undefined | null): User | null {
  if (!req) return null;
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  const raw = auth.slice(7).trim();
  if (!raw) return null;
  return authenticateApiToken(raw);
}

/**
 * Unified user authentication for user-facing APIs: session cookie first,
 * personal Bearer API token as fallback. Pass the incoming `Request` so token
 * auth can engage. Admin-only routes keep using `requireAdmin()` WITHOUT the
 * request — API tokens can never touch suffix/platform management.
 */
export async function requireUser(req?: Request): Promise<User> {
  let user: User | null = null;
  try {
    user = await getCurrentSessionUser();
  } catch {
    // No request/cookie scope (e.g. direct handler invocation in tests) —
    // fall through to Bearer token auth below.
  }
  if (!user && req) {
    user = getUserFromBearerToken(req);
  }
  if (!user) {
    throw new ApiError('Authentication required', 401, 'unauthorized');
  }
  if (user.bannedAt) {
    throw new ApiError('Your account has been suspended', 403, 'account_banned');
  }
  return user;
}

/**
 * Optional-viewer variant for public endpoints (suffix catalog, availability
 * check): session or Bearer token when present, null for anonymous callers.
 */
export async function getOptionalViewer(req?: Request): Promise<User | null> {
  try {
    const sessionUser = await getCurrentSessionUser();
    if (sessionUser) return sessionUser;
  } catch {
    // no cookie scope — ignore
  }
  return getUserFromBearerToken(req);
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== 'admin') {
    throw new ApiError('Administrator privileges required', 403, 'forbidden');
  }
  return user;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {})
      },
      { status: err.statusCode }
    );
  }
  if (err instanceof RegistryDriverError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 502 }
    );
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first?.message || 'Validation failed',
        code: 'validation_error',
        issues: err.issues
      },
      { status: 400 }
    );
  }
  console.error('[api] Unhandled error:', err);
  return NextResponse.json(
    { error: 'Internal server error', code: 'internal_error' },
    { status: 500 }
  );
}
