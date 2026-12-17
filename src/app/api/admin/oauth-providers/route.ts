import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import {
  createOAuthProvider,
  discoverOidcEndpoints,
  listOAuthProvidersForAdmin,
  OAUTH_PROVIDER_PRESETS
} from '@/services/oauth-providers';

export const dynamic = 'force-dynamic';

const createProviderSchema = z.object({
  slug: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(64),
  kind: z.enum(['seus', 'github', 'google', 'oidc']).default('oidc'),
  issuerUrl: z.string().trim().max(500).optional().default(''),
  authorizationUrl: z.string().trim().max(500).optional().default(''),
  tokenUrl: z.string().trim().max(500).optional().default(''),
  userInfoUrl: z.string().trim().max(500).optional().default(''),
  scopes: z.string().trim().max(300).optional().default('openid profile email'),
  clientId: z.string().trim().min(1, 'Client ID is required').max(300),
  clientSecret: z.string().trim().max(500).optional().default(''),
  logoDataUrl: z.string().nullable().optional(),
  usePkce: z.boolean().optional(),
  enabled: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(100),
  signupBonusQuota: z.number().int().min(0).max(100_000).optional().default(0)
});

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({
      providers: await listOAuthProvidersForAdmin(),
      presets: OAUTH_PROVIDER_PRESETS
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const parsed = createProviderSchema.parse(await req.json());

    let authorizationUrl = parsed.authorizationUrl;
    let tokenUrl = parsed.tokenUrl;
    let userInfoUrl = parsed.userInfoUrl;
    let scopes = parsed.scopes;
    let issuerUrl = parsed.issuerUrl;
    let usePkce = parsed.usePkce;

    // Auto-discover endpoints if Provider URL was given without manual URLs
    if (issuerUrl && (!authorizationUrl || !tokenUrl)) {
      const discovered = await discoverOidcEndpoints(issuerUrl);
      issuerUrl = discovered.issuer;
      authorizationUrl = authorizationUrl || discovered.authorizationUrl;
      tokenUrl = tokenUrl || discovered.tokenUrl;
      userInfoUrl = userInfoUrl || discovered.userInfoUrl;
      scopes = scopes || discovered.scopes;
      if (usePkce === undefined) usePkce = discovered.usePkce;
    }

    if (!authorizationUrl || !tokenUrl) {
      return NextResponse.json(
        {
          error:
            'Authorization URL and Token URL are required (or provide a discoverable OIDC Provider URL).'
        },
        { status: 400 }
      );
    }

    const created = await createOAuthProvider({
      ...parsed,
      issuerUrl,
      authorizationUrl,
      tokenUrl,
      userInfoUrl,
      scopes,
      usePkce
    });

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.oauth_provider_created',
      targetType: 'oauth_provider',
      targetId: created.id,
      ipAddress: clientIp(req),
      metadata: { slug: created.slug, kind: created.kind }
    });

    return NextResponse.json({ ok: true, provider: created }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && !(err instanceof z.ZodError)) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
