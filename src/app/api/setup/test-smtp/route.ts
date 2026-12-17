import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { checkRequestRateLimit } from '@/core/net/rate-limit';
import { sendViaHttpMail } from '@/core/drivers/mail/http';
import { isSetupCompleted } from '@/services/settings';

export const dynamic = 'force-dynamic';

const testMailSchema = z.object({
  host: z
    .string()
    .trim()
    .min(1, 'Mail provider ("resend", "brevo", or https:// URL) is required')
    .max(255),
  port: z.coerce.number().int().min(1).max(65535).default(443),
  secure: z.boolean().default(true),
  user: z.string().trim().max(255).default(''),
  pass: z.string().max(512).default(''),
  fromEmail: z.string().trim().email('Valid From email is required'),
  fromName: z.string().trim().max(120).default('PFS Registry'),
  toEmail: z.string().trim().email('Valid recipient email is required')
});

export async function POST(req: Request) {
  try {
    const rl = checkRequestRateLimit(req, 'setup.submit');
    if (!rl.allowed) {
      throw new ApiError('Too many test requests, please try again later', 429, 'rate_limited');
    }

    if (await isSetupCompleted()) {
      await requireAdmin();
    }

    const input = testMailSchema.parse(await req.json());
    const result = await sendViaHttpMail(
      {
        providerOrUrl: input.host,
        apiKey: input.pass,
        fromEmail: input.fromEmail,
        fromName: input.fromName
      },
      {
        to: input.toEmail,
        subject: `[${input.fromName || 'PFS Registry'}] HTTP Mail Test Successful`,
        text: 'Your Cloudflare Workers HTTP mail configuration is working properly!',
        html: `<p>Your <strong>${input.fromName || 'PFS Registry'}</strong> HTTP mail configuration is working properly on Cloudflare Workers!</p>`
      }
    );

    if (result.status !== 'sent') {
      return NextResponse.json(
        { ok: false, error: result.error || 'Mail test failed' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      messageId: result.messageId ?? 'ok'
    });
  } catch (err) {
    return handleApiError(err);
  }
}
