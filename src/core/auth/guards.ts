import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import type { User } from '@/db/schema';
import { RegistryDriverError } from '@/core/drivers/registry';
import { isUserGithubVerificationSatisfied } from './oauth';
import { getCurrentSessionUser } from './session';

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

export async function requireUser(_req?: Request): Promise<User> {
  const user = await getCurrentSessionUser();
  if (!user) {
    throw new ApiError('Authentication required', 401, 'unauthorized');
  }
  if (user.bannedAt) {
    throw new ApiError('Your account has been suspended', 403, 'account_banned');
  }
  if (!(await isUserGithubVerificationSatisfied(user))) {
    throw new ApiError(
      'GitHub developer verification is required before using this service',
      403,
      'github_verification_required'
    );
  }
  return user;
}

export async function getOptionalViewer(_req?: Request): Promise<User | null> {
  try {
    return await getCurrentSessionUser();
  } catch {
    return null;
  }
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
