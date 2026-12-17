import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { getSettingBool, getSettingInt } from '@/services/settings';

export const dynamic = 'force-dynamic';

/**
 * GET /api/invites/validate?code=ABCD2345
 * Public rate-limited endpoint used by the Sign-In page to validate an invite code
 * and display the bonus domain quota reward before OAuth sign-in.
 */
export async function GET(req: Request) {
  const rl = checkRequestRateLimit(req, 'auth.oauth');
  if (!rl.allowed) {
    return NextResponse.json(
      { valid: false, reason: 'rate_limited', rewardQuota: 0 },
      { status: 429 }
    );
  }

  const inviteEnabled = await getSettingBool('invite.enabled');
  const rewardQuota = inviteEnabled ? await getSettingInt('invite.rewardQuota', 1) : 0;

  if (!inviteEnabled) {
    return NextResponse.json({ valid: false, reason: 'disabled', rewardQuota: 0 });
  }

  const url = new URL(req.url);
  const code = (url.searchParams.get('code') || '').trim().toUpperCase();
  if (!code || !/^[A-Z0-9]{4,16}$/.test(code)) {
    return NextResponse.json({ valid: false, reason: 'invalid_format', rewardQuota });
  }

  const db = getDb();
  const inviter = await db
    .select({ name: users.name, bannedAt: users.bannedAt })
    .from(users)
    .where(eq(users.inviteCode, code))
    .get();

  if (!inviter || inviter.bannedAt) {
    return NextResponse.json({ valid: false, reason: 'not_found', rewardQuota });
  }

  return NextResponse.json({
    valid: true,
    inviterName: inviter.name,
    rewardQuota
  });
}
