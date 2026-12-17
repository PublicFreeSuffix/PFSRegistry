import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { buildTestEmail, sendMail } from '@/core/drivers/mail';

const testEmailSchema = z.object({
  to: z.string().trim().email('Please enter a valid recipient email address')
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = testEmailSchema.parse(await req.json());
    const tpl = await buildTestEmail();
    const result = await sendMail({
      to: body.to,
      template: 'smtp_test',
      ...tpl
    });

    if (result.status !== 'sent') {
      return NextResponse.json(
        { ok: false, status: result.status, error: result.error || 'Email delivery failed' },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, messageId: result.messageId });
  } catch (err) {
    return handleApiError(err);
  }
}
