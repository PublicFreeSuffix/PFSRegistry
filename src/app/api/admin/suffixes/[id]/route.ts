import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { updateSuffixById } from '@/services/suffixes';

const patchSuffixSchema = z.object({
  enabled: z.boolean().optional(),
  maxPerUser: z.coerce.number().int().min(1).max(1000).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(100000).optional()
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = patchSuffixSchema.parse(await req.json());
    const updated = updateSuffixById(id, body);
    return NextResponse.json({ suffix: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
