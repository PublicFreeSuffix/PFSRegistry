import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { grantSuffixToUser, listSuffixGrants, revokeSuffixGrant } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

const grantSchema = z.object({
  userId: z.string().min(1).optional(),
  userEmail: z.string().trim().toLowerCase().email().optional()
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const grants = listSuffixGrants(id).map((g) => ({
      id: g.id,
      userId: g.userId,
      userEmail: g.userEmail,
      userName: g.userName,
      banned: Boolean(g.userBanned),
      createdAt: g.createdAt.toISOString()
    }));
    return NextResponse.json({ grants });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = grantSchema.parse(await req.json());

    let userId = body.userId;
    if (!userId && body.userEmail) {
      const user = getDb().select().from(users).where(eq(users.email, body.userEmail)).get();
      if (!user) {
        return NextResponse.json(
          { error: 'No user found with this email', code: 'user_not_found' },
          { status: 404 }
        );
      }
      userId = user.id;
    }
    if (!userId) {
      return NextResponse.json(
        { error: 'userId or userEmail is required', code: 'validation_error' },
        { status: 400 }
      );
    }

    grantSuffixToUser({ suffixId: id, userId, grantedByUserId: admin.id });
    const grants = listSuffixGrants(id).map((g) => ({
      id: g.id,
      userId: g.userId,
      userEmail: g.userEmail,
      userName: g.userName,
      banned: Boolean(g.userBanned),
      createdAt: g.createdAt.toISOString()
    }));
    return NextResponse.json({ ok: true, grants }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const url = new URL(req.url);
    const userId = url.searchParams.get('userId') ?? '';
    if (!userId) {
      return NextResponse.json(
        { error: 'userId query parameter is required', code: 'validation_error' },
        { status: 400 }
      );
    }
    revokeSuffixGrant({ suffixId: id, userId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
