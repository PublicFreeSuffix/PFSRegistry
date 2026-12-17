import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { discoverOidcEndpoints } from '@/services/oauth-providers';

export const dynamic = 'force-dynamic';

const discoverSchema = z.object({
  url: z.string().trim().url('Please enter a valid Provider URL')
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { url } = discoverSchema.parse(await req.json());
    const endpoints = await discoverOidcEndpoints(url);
    return NextResponse.json({ ok: true, endpoints });
  } catch (err) {
    if (err instanceof Error && !(err instanceof z.ZodError)) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
