import { NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { listUserContacts } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const contacts = await listUserContacts(user.id);
    return NextResponse.json({
      contacts: contacts.map((c) => ({
        id: c.id,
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
      }))
    });
  } catch (err) {
    return handleApiError(err);
  }
}
