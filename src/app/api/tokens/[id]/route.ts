import { NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { revokeApiToken } from '@/services/api-tokens';

/** Revokes (deletes) one of the caller's personal API tokens. */
export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    revokeApiToken({ userId: user.id, tokenId: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
