import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthAccounts } from '@/db/schema';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { listActiveOAuthProviders } from '@/services/oauth-providers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await requireAdmin();
    const db = getDb();
    const [bindings, availableProviders] = await Promise.all([
      db.select().from(oauthAccounts).where(eq(oauthAccounts.userId, admin.id)).all(),
      listActiveOAuthProviders()
    ]);

    return NextResponse.json({
      adminEmail: admin.email,
      bindings: bindings.map((b) => ({
        id: b.id,
        provider: b.provider,
        providerAccountId: b.providerAccountId,
        providerEmail: b.providerEmail,
        providerUsername: b.providerUsername,
        createdAt: b.createdAt.toISOString()
      })),
      availableProviders
    });
  } catch (err) {
    return handleApiError(err);
  }
}
