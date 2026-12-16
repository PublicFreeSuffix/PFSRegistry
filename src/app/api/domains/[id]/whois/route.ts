import { NextResponse } from 'next/server';
import { z } from 'zod';
import { whoisContactFieldsSchema } from '@/core/validation/domain';
import { ApiError, handleApiError, requireUser } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { bindUserDomainContact, updateUserDomainWhois } from '@/services/domains';

const updateWhoisBodySchema = z
  .object({
    /** MyBlogs bind form: rebind the holder to an existing contact */
    contactId: z.string().min(1).optional(),
    /** Panel/update form: replace holder details */
    contact: whoisContactFieldsSchema.optional(),
    label: z.string().trim().max(60).optional()
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.contactId) === Boolean(v.contact)) {
      ctx.addIssue({
        code: 'custom',
        path: ['contact'],
        message: 'Provide either contactId (bind) or contact details (update), exactly one'
      });
    }
  });

/**
 * `PATCH /api/domains/[id]/whois` — two forms, one endpoint:
 * - `{ contactId }`: bind an existing holder (MyBlogs-compatible, also works
 *   with Bearer API tokens)
 * - `{ contact, label? }`: update the holder's details (panel form)
 * Session cookie or Bearer API token — identical treatment.
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const rl = checkRequestRateLimit(req, 'domains.update', user.id);
    if (!rl.allowed) {
      throw new ApiError('Too many update requests', 429, 'rate_limited');
    }

    const { id } = await context.params;
    const body = updateWhoisBodySchema.parse(await req.json());

    const domain =
      'contactId' in body && body.contactId
        ? await bindUserDomainContact({
            user,
            domainRef: id,
            contactRef: body.contactId,
            ipAddress: clientIp(req)
          })
        : await updateUserDomainWhois({
            user,
            domainId: id,
            contact: body.contact!,
            label: body.label,
            ipAddress: clientIp(req)
          });

    return NextResponse.json({ domain });
  } catch (err) {
    return handleApiError(err);
  }
}
