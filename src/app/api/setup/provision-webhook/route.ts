import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getRegistryDriver, RegistryDriverError } from '@/core/drivers/registry';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { RECOMMENDED_PFS_WEBHOOK_EVENTS } from '@/core/webhooks/pfs-verify';
import { getSetting, isSetupCompleted, setSettings } from '@/services/settings';

export const dynamic = 'force-dynamic';

const provisionSchema = z.object({
  baseUrl: z.string().trim().optional(),
  apiToken: z.string().trim().optional(),
  webhookUrl: z.string().trim().url('Valid HTTPS webhook URL is required'),
  events: z.array(z.string().min(1)).min(1).optional()
});

const deleteSchema = z.object({
  baseUrl: z.string().trim().optional(),
  apiToken: z.string().trim().optional(),
  webhookId: z.string().trim().min(1, 'webhookId is required')
});

async function resolveDriverConfig(input: { baseUrl?: string; apiToken?: string }) {
  const baseUrl = input.baseUrl?.trim() || (await getSetting('pfs.apiBaseUrl'));
  const apiToken = input.apiToken?.trim() || (await getSetting('pfs.apiToken'));
  if (!baseUrl || !apiToken) {
    throw new ApiError('PFS API Base URL and Bearer token are required', 400, 'pfs_not_configured');
  }
  return { baseUrl, apiToken };
}

/**
 * POST /api/setup/provision-webhook
 * Registers this PFSRegistry instance's `/api/webhooks/pfs` callback URL on MyBlogs
 * via `POST /api/me/webhooks` (available to active BYOS/private suffix owners in MyBlogs v3.37.0+).
 */
export async function POST(req: Request) {
  try {
    const completed = await isSetupCompleted();
    if (completed) {
      await requireAdmin();
    }

    const body = provisionSchema.parse(await req.json());
    const { baseUrl, apiToken } = await resolveDriverConfig(body);
    const driver = await getRegistryDriver({ baseUrl, apiToken });
    const events = body.events ?? [...RECOMMENDED_PFS_WEBHOOK_EVENTS];

    try {
      const created = await driver.createWebhook(body.webhookUrl, events);

      // If called from Admin Console after setup, immediately persist the secret & ID
      if (completed) {
        await setSettings({
          'pfs.webhookSecret': created.webhook.secret,
          'pfs.webhookId': created.webhook.id,
          'pfs.webhookUrl': body.webhookUrl
        });
      }

      return NextResponse.json({
        ok: true,
        webhook: {
          id: created.webhook.id,
          secret: created.webhook.secret,
          url: body.webhookUrl,
          events
        },
        persisted: completed
      });
    } catch (err) {
      if (err instanceof RegistryDriverError && err.statusCode === 401) {
        throw new ApiError(
          `MyBlogs /api/me/webhooks requires a browser session (API tokens mbt_ are not accepted on /api/me/webhooks). Please open ${baseUrl}/settings → Webhooks in your browser, add ${body.webhookUrl}, and paste the generated whsec_... signing secret below.`,
          401,
          'webhook_browser_session_required',
          { settingsUrl: `${baseUrl.replace(/\/+$/, '')}/settings` }
        );
      }
      if (err instanceof RegistryDriverError && err.statusCode === 409) {
        // Endpoint already exists upstream — locate its ID so the user can delete & re-provision
        let existingWebhookId: string | null = null;
        try {
          const list = await driver.listWebhooks();
          const targetNorm = body.webhookUrl.trim().toLowerCase().replace(/\/+$/, '');
          const match = list.webhooks.find(
            (w) => w.url.trim().toLowerCase().replace(/\/+$/, '') === targetNorm
          );
          existingWebhookId = match?.id ?? null;
        } catch {
          // ignore list fallback failure
        }
        throw new ApiError(
          'This webhook URL is already registered on MyBlogs. You can delete the existing one and re-register to get a fresh signing secret, or paste your existing whsec_ secret manually.',
          409,
          'webhook_already_registered',
          existingWebhookId ? { existingWebhookId } : undefined
        );
      }
      throw err;
    }
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/setup/provision-webhook
 * Rollback / reset: deletes an upstream webhook endpoint by ID.
 */
export async function DELETE(req: Request) {
  try {
    const completed = await isSetupCompleted();
    if (completed) {
      await requireAdmin();
    }

    const body = deleteSchema.parse(await req.json());
    const { baseUrl, apiToken } = await resolveDriverConfig(body);
    const driver = await getRegistryDriver({ baseUrl, apiToken });

    await driver.deleteWebhook(body.webhookId);

    if (completed && (await getSetting('pfs.webhookId')) === body.webhookId) {
      await setSettings({
        'pfs.webhookId': '',
        'pfs.webhookUrl': '',
        'pfs.webhookSecret': ''
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
