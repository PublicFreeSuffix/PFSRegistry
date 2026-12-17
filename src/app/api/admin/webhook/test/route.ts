import { NextResponse } from 'next/server';
import { getRegistryDriver } from '@/core/drivers/registry';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { getSetting } from '@/services/settings';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/webhook/test
 * Triggers MyBlogs `POST /api/me/webhooks/[id]/test` to queue a signed `ping` delivery.
 */
export async function POST() {
  try {
    await requireAdmin();
    const webhookId = (await getSetting('pfs.webhookId')).trim();
    if (!webhookId) {
      throw new ApiError(
        'No provisioned upstream webhook ID found. Use one-click Register Webhook first.',
        400,
        'webhook_id_missing'
      );
    }

    const driver = await getRegistryDriver();
    const result = await driver.testWebhook(webhookId);
    return NextResponse.json({
      ok: true,
      deliveryId: result.deliveryId
    });
  } catch (err) {
    return handleApiError(err);
  }
}
