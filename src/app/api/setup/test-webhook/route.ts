import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { signPfsWebhookPayload, verifyPfsWebhookSignature } from '@/core/webhooks/pfs-verify';
import { getSetting, isSetupCompleted } from '@/services/settings';
import { processPfsWebhookEvent } from '@/services/webhook-sync';

export const dynamic = 'force-dynamic';

const selfTestSchema = z.object({
  secret: z.string().trim().optional()
});

/**
 * POST /api/setup/test-webhook
 * Locally signs a `ping` envelope using MyBlogs' exact `X-Comit-Signature` contract
 * and verifies it through `verifyPfsWebhookSignature` (+ records delivery once setup is complete).
 */
export async function POST(req: Request) {
  try {
    const completed = await isSetupCompleted();
    if (completed) {
      await requireAdmin();
    }

    const raw = await req.json().catch(() => ({}));
    const body = selfTestSchema.parse(raw && typeof raw === 'object' ? raw : {});
    const secret =
      body.secret?.trim() ||
      (await getSetting('pfs.webhookSecret')) ||
      process.env.PFS_WEBHOOK_SECRET ||
      '';

    if (!secret) {
      throw new ApiError(
        'Enter or save a webhook signing secret (whsec_...) first.',
        400,
        'webhook_secret_missing'
      );
    }

    const deliveryId = `selftest_${crypto.randomUUID()}`;
    const envelope = {
      deliveryId,
      event: 'ping',
      data: { message: 'webhook self-test' }
    };
    const rawBody = JSON.stringify(envelope);
    const { signatureHeader, timestampHeader } = signPfsWebhookPayload(secret, rawBody);

    const headers = new Headers({
      'x-comit-signature': signatureHeader,
      'x-comit-timestamp': timestampHeader,
      'x-comit-event': 'ping'
    });

    const verified = verifyPfsWebhookSignature(secret, rawBody, headers);
    if (!verified) {
      throw new ApiError('Signature self-verification failed', 500, 'signature_self_test_failed');
    }

    if (completed) {
      await processPfsWebhookEvent(envelope);
    }

    return NextResponse.json({
      ok: true,
      verified: true,
      deliveryId,
      secretPrefix: secret.slice(0, 10)
    });
  } catch (err) {
    return handleApiError(err);
  }
}
