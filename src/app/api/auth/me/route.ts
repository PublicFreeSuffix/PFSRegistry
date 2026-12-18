import { NextResponse } from 'next/server';
import { getCurrentSessionUser } from '@/core/auth/session';
import { getPublicSiteConfig } from '@/services/settings';
import { countUserActiveDomains } from '@/services/domains';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { recordAuditLog } from '@/core/events/listeners';
import { clientIp } from '@/core/net/real-ip';

export const dynamic = 'force-dynamic';

const NAME_MAX_LENGTH = 50;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export async function GET() {
  const site = await getPublicSiteConfig();
  const user = await getCurrentSessionUser();

  if (!user) {
    return NextResponse.json({ user: null, site });
  }

  const usedDomains = await countUserActiveDomains(user.id);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      role: user.role,
      domainQuota: user.domainQuota,
      usedDomains,
      inviteCode: user.inviteCode,
      locale: user.locale
    },
    site
  });
}

/**
 * Update the signed-in user's own profile. Currently supports changing the nickname.
 */
export async function PATCH(req: Request) {
  try {
    const user = await requireUser(req);
    const body = (await req.json().catch(() => null)) as { name?: unknown } | null;

    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!rawName) {
      throw new ApiError('Nickname cannot be empty', 400, 'invalid_name');
    }
    if (rawName.length > NAME_MAX_LENGTH) {
      throw new ApiError(
        `Nickname must be at most ${NAME_MAX_LENGTH} characters`,
        400,
        'invalid_name'
      );
    }
    if (CONTROL_CHARS.test(rawName)) {
      throw new ApiError('Nickname contains invalid characters', 400, 'invalid_name');
    }

    const now = new Date();
    const db = getDb();
    await db
      .update(users)
      .set({ name: rawName, updatedAt: now })
      .where(eq(users.id, user.id))
      .run();

    await recordAuditLog({
      actorUserId: user.id,
      action: 'profile.nickname_updated',
      targetType: 'user',
      targetId: user.id,
      ipAddress: clientIp(req),
      metadata: { from: user.name, to: rawName }
    });

    const usedDomains = await countUserActiveDomains(user.id);
    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: rawName,
        avatarUrl: user.avatarUrl,
        role: user.role,
        domainQuota: user.domainQuota,
        usedDomains,
        inviteCode: user.inviteCode,
        locale: user.locale
      }
    });
  } catch (err) {
    return handleApiError(err);
  }
}
