import { NextResponse } from 'next/server';
import { z } from 'zod';
import { whoisContactFieldsSchema } from '@/core/validation/domain';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { updateUserContactByRef } from '@/services/domains';

const updateContactBodySchema = whoisContactFieldsSchema.extend({
  label: z.string().trim().max(60).optional()
});

/**
 * MyBlogs-compatible `PATCH /api/domains/contacts/[id]`: updates one of the
 * caller's WHOIS holder contacts (local id or upstream contact id both work).
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = updateContactBodySchema.parse(await req.json());
    const { label, ...contact } = body;

    const res = await updateUserContactByRef({ user, contactRef: id, contact, label });
    return NextResponse.json({
      contact: {
        ...res.contact,
        verifiedAt: res.contact.verifiedAt ? res.contact.verifiedAt.toISOString() : null
      },
      emailChanged: res.emailChanged
    });
  } catch (err) {
    return handleApiError(err);
  }
}
