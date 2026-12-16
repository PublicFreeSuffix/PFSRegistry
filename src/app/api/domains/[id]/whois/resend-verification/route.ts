import { NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/core/auth/guards';
import { resendUserDomainWhoisVerification } from '@/services/domains';

/**
 * MyBlogs-compatible alias for WHOIS verification resend
 * (`POST /api/domains/[id]/whois/resend-verification`).
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const res = await resendUserDomainWhoisVerification({ user, domainId: id });
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
