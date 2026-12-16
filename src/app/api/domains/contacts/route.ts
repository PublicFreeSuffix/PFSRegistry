import { NextResponse } from 'next/server';
import { whoisContactFieldsSchema } from '@/core/validation/domain';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { createLocalAndUpstreamContact, listUserContacts } from '@/services/domains';

export const dynamic = 'force-dynamic';

function serializeContact(c: {
  id: string;
  upstreamContactId: string;
  handle: string;
  label: string | null;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  province: string;
  city: string;
  address1: string | null;
  address2: string | null;
  phone: string | null;
  fax: string | null;
  verifiedAt: Date | null;
}) {
  return {
    id: c.id,
    upstreamContactId: c.upstreamContactId,
    handle: c.handle,
    label: c.label,
    firstName: c.firstName,
    lastName: c.lastName,
    email: c.email,
    country: c.country,
    province: c.province,
    city: c.city,
    address1: c.address1,
    address2: c.address2,
    phone: c.phone,
    fax: c.fax,
    verifiedAt: c.verifiedAt ? c.verifiedAt.toISOString() : null
  };
}

/**
 * MyBlogs-compatible contacts endpoints (`GET|POST /api/domains/contacts`).
 * Session cookie or Bearer API token — same treatment for both.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const contacts = listUserContacts(user.id).map(serializeContact);
    return NextResponse.json({ contacts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const contact = whoisContactFieldsSchema.parse(body);
    const label =
      typeof body.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 60)
        : undefined;

    const created = await createLocalAndUpstreamContact({
      userId: user.id,
      contact,
      label
    });
    return NextResponse.json({ contact: serializeContact(created) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
