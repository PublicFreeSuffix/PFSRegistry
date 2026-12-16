import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { isSetupCompleted } from '@/services/settings';
import { buildTestEmail } from '@/core/drivers/mail/templates';

export const dynamic = 'force-dynamic';

const testSmtpSchema = z.object({
  host: z.string().trim().min(1, 'SMTP host is required').max(255),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  secure: z.boolean().default(false),
  user: z.string().trim().max(255).optional().default(''),
  pass: z.string().max(512).optional().default(''),
  fromEmail: z.string().trim().email('Valid From email is required'),
  fromName: z.string().trim().max(120).optional().default('PFS Registry'),
  toEmail: z.string().trim().email('Valid recipient email is required')
});

/**
 * POST /api/setup/test-smtp
 * Tests arbitrary SMTP credentials (used during Setup Wizard before saving, or by Admin).
 */
export async function POST(req: Request) {
  try {
    if (isSetupCompleted()) {
      await requireAdmin();
    }

    const body = testSmtpSchema.parse(await req.json());
    const transporter = nodemailer.createTransport({
      host: body.host,
      port: body.port,
      secure: body.secure,
      ...(body.user ? { auth: { user: body.user, pass: body.pass } } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000
    });

    await transporter.verify();
    const tpl = buildTestEmail();
    const from = body.fromName
      ? `"${body.fromName.replace(/"/g, '')}" <${body.fromEmail}>`
      : body.fromEmail;

    const info = await transporter.sendMail({
      from,
      to: body.toEmail,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text
    });

    return NextResponse.json({
      ok: true,
      messageId: info.messageId
    });
  } catch (err) {
    if (err instanceof ApiError) return handleApiError(err);
    if (err instanceof z.ZodError) return handleApiError(err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'SMTP connection or delivery failed',
        code: 'smtp_test_failed'
      },
      { status: 400 }
    );
  }
}
