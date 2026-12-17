import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import { deleteOAuthProvider, updateOAuthProvider } from '@/services/oauth-providers';

export const dynamic = 'force-dynamic';

const updateProviderSchema = z.object({
  slug: z.string().trim().min(1).max(32).optional(),
  name: z.string().trim().min(1).max(64).optional(),
  kind: z.enum(['seus', 'github', 'google', 'oidc']).optional(),
  issuerUrl: z.string().trim().max(500).optional(),
  authorizationUrl: z.string().trim().min(1).max(500).optional(),
  tokenUrl: z.string().trim().min(1).max(500).optional(),
  userInfoUrl: z.string().trim().max(500).optional(),
  scopes: z.string().trim().max(300).optional(),
  clientId: z.string().trim().min(1).max(300).optional(),
  clientSecret: z.string().trim().max(500).optional(),
  logoDataUrl: z.string().nullable().optional(),
  usePkce: z.boolean().optional(),
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  signupBonusQuota: z.number().int().min(0).max(100_000).optional()
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = updateProviderSchema.parse(await req.json());
    const updated = await updateOAuthProvider(id, body);

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.oauth_provider_updated',
      targetType: 'oauth_provider',
      targetId: id,
      ipAddress: clientIp(req),
      metadata: { slug: updated.slug, enabled: updated.enabled }
    });

    return NextResponse.json({ ok: true, provider: updated });
  } catch (err) {
    if (err instanceof Error && !(err instanceof z.ZodError)) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    await deleteOAuthProvider(id);

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.oauth_provider_deleted',
      targetType: 'oauth_provider',
      targetId: id,
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
