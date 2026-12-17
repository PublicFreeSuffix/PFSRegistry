import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyPfsWebhookSignature } from '@/core/webhooks/pfs-verify';
import { getSetting } from '@/services/settings';
import { processPfsWebhookEvent } from '@/services/webhook-sync';

export const dynamic = 'force-dynamic';

const webhookBodySchema = z.object({
  deliveryId: z.string().min(1),
  event: z.string().min(1),
  data: z.record(z.string(), z.unknown()).default({})
});

/**
 * POST /api/webhooks/pfs
 * Receives signed outbound webhooks from MyBlogs / SEUS Community.
 */
export async function POST(req: Request) {
  const secret = (await getSetting('pfs.webhookSecret')) || process.env.PFS_WEBHOOK_SECRET || '';
  if (!secret) {
    return NextResponse.json(
      { error: 'Webhook secret is not configured', code: 'webhook_not_configured' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  if (!verifyPfsWebhookSignature(secret, rawBody, req.headers)) {
    return NextResponse.json(
      { error: 'Invalid webhook signature', code: 'invalid_signature' },
      { status: 401 }
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = webhookBodySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Malformed webhook envelope', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const result = await processPfsWebhookEvent(parsed.data);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error('[webhook:pfs] Failed to process delivery:', err);
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
