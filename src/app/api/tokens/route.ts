import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { createApiToken, listApiTokens } from '@/services/api-tokens';

export const dynamic = 'force-dynamic';

const createTokenSchema = z.object({
  name: z.string().trim().max(80).optional()
});

function serializeToken(t: {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}) {
  return {
    id: t.id,
    name: t.name,
    tokenPrefix: t.tokenPrefix,
    createdAt: t.createdAt.toISOString(),
    lastUsedAt: t.lastUsedAt ? t.lastUsedAt.toISOString() : null
  };
}

/** Lists the caller's personal API tokens (no secrets). */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return NextResponse.json({ tokens: listApiTokens(user.id).map(serializeToken) });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Creates a personal API token. The plaintext `pfr_…` token is returned once
 * and cannot be retrieved again. Session auth only — tokens are issued from
 * the panel, then used as `Authorization: Bearer pfr_…` on every API route.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = createTokenSchema.parse(await req.json().catch(() => ({})));
    const { token, record } = createApiToken({ userId: user.id, name: body.name });
    return NextResponse.json({ token, record: serializeToken(record) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
