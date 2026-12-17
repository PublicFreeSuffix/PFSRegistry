import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { verifyPassword } from '@/core/auth/password';
import { createSessionForUser, setSessionCookie } from '@/core/auth/session';
import { ApiError, handleApiError } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';

const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

/**
 * Password login is strictly restricted to administrator accounts created during setup.
 * Regular users MUST sign in via OAuth (GitHub / Google).
 */
export async function POST(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'auth.login');
    if (!rl.allowed) {
      throw new ApiError('Too many login attempts. Please try again later.', 429, 'rate_limited');
    }

    const body = adminLoginSchema.parse(await req.json());
    const email = body.email.toLowerCase();
    const db = getDb();
    const user = await db.select().from(users).where(eq(users.email, email)).get();

    if (!user || user.role !== 'admin' || !user.passwordHash) {
      throw new ApiError('Invalid administrator credentials', 401, 'invalid_credentials');
    }

    if (user.bannedAt) {
      throw new ApiError('Your account has been suspended', 403, 'account_banned');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      throw new ApiError('Invalid administrator credentials', 401, 'invalid_credentials');
    }

    const { token, expiresAt } = await createSessionForUser({
      userId: user.id,
      ipAddress: clientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name, role: user.role }
    });
  } catch (err) {
    return handleApiError(err);
  }
}
