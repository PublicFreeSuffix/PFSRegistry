import { NextResponse } from 'next/server';
import { domainRegisterInputSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { countUserActiveDomains, listUserDomains, registerUserDomain } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const items = await listUserDomains(user.id);
    return NextResponse.json({
      domains: items,
      quota: {
        used: await countUserActiveDomains(user.id),
        total: user.domainQuota
      }
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const rl = checkRequestRateLimit(req, 'domains.register', user.id);
    if (!rl.allowed) {
      throw new ApiError(
        'Too many registration requests. Please wait a moment.',
        429,
        'rate_limited'
      );
    }

    const body = domainRegisterInputSchema.parse(await req.json());
    const domain = await registerUserDomain({
      user,
      suffixId: body.suffixId,
      label: body.label,
      years: body.years,
      nameservers: body.nameservers,
      whois: body.whois as
        | { contactId: string }
        | { contact: NonNullable<typeof body.whois.contact>; label?: string },
      ipAddress: clientIp(req)
    });

    return NextResponse.json({ domain }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
