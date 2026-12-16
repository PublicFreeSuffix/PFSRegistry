import { NextResponse } from 'next/server';
import { domainCheckQuerySchema } from '@/core/validation/domain';
import { ApiError, getOptionalViewer, handleApiError } from '@/core/auth/guards';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { checkDomainAvailability } from '@/services/domains';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'domains.check');
    if (!rl.allowed) {
      throw new ApiError('Too many availability checks. Please slow down.', 429, 'rate_limited');
    }

    const url = new URL(req.url);
    const query = domainCheckQuerySchema.parse({
      suffixId: url.searchParams.get('suffixId') ?? '',
      label: url.searchParams.get('label') ?? ''
    });

    // Private suffixes are only checkable by admins and explicitly granted users
    // (session cookie OR Bearer API token)
    const viewer = await getOptionalViewer(req);
    const result = await checkDomainAvailability(query.suffixId, query.label, viewer);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
