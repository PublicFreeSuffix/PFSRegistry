import { NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { unbindOAuthAccountForUser } from '@/services/oauth-rewards';

export const dynamic = 'force-dynamic';

/**
 * Unbinds one of the current user's OAuth bindings. Refuses to remove the last
 * remaining login method when the account has no password fallback.
 */
export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;

    const result = await unbindOAuthAccountForUser({ userId: user.id, bindingId: id });
    if (!result.ok) {
      if (result.code === 'last_login_method') {
        return NextResponse.json(
          { error: 'last_login_method', message: 'Cannot unbind your only login method.' },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { error: 'not_found', message: 'Binding not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, provider: result.provider });
  } catch (err) {
    return handleApiError(err);
  }
}
