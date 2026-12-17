import { NextResponse } from 'next/server';
import { adminSettingsUpdateSchema } from '@/core/validation/domain';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import { getRegistryDriver } from '@/core/drivers/registry';
import { RECOMMENDED_PFS_WEBHOOK_EVENTS } from '@/core/webhooks/pfs-verify';
import {
  deriveAlignedWebhookUrl,
  getAdminSettingsSnapshot,
  getSetting,
  setSettings
} from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ settings: await getAdminSettingsSnapshot() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = adminSettingsUpdateSchema.parse(await req.json());

    const prevPublicUrl = (await getSetting('app.publicUrl')).trim().replace(/\/+$/, '');
    const prevWebhookUrl = (await getSetting('pfs.webhookUrl')).trim().replace(/\/+$/, '');
    const prevWebhookId = (await getSetting('pfs.webhookId')).trim();

    const nextPublicUrl =
      body.appPublicUrl !== undefined
        ? body.appPublicUrl.trim().replace(/\/+$/, '')
        : prevPublicUrl;

    // Auto-align pfs.webhookUrl to `${nextPublicUrl}/api/webhooks/pfs` when System Public URL is set
    // and the admin did not manually override it to a custom non-standard webhook endpoint.
    let effectiveWebhookUrl =
      body.pfsWebhookUrl !== undefined ? body.pfsWebhookUrl.trim().replace(/\/+$/, '') : undefined;
    let webhookAligned = false;

    if (nextPublicUrl) {
      const alignedUrl = deriveAlignedWebhookUrl(nextPublicUrl);
      const submittedMatchesPrev =
        effectiveWebhookUrl === undefined ||
        effectiveWebhookUrl === '' ||
        effectiveWebhookUrl === prevWebhookUrl;
      const isStandardPath =
        !effectiveWebhookUrl || effectiveWebhookUrl.endsWith('/api/webhooks/pfs');

      if (submittedMatchesPrev && isStandardPath && effectiveWebhookUrl !== alignedUrl) {
        effectiveWebhookUrl = alignedUrl;
        webhookAligned = true;
      }
    }

    const updates: Record<string, string | number | boolean | undefined> = {
      ...(body.appPublicUrl !== undefined ? { 'app.publicUrl': nextPublicUrl } : {}),
      'brand.name': body.brandName,
      'brand.copyright': body.copyrightName,
      'brand.contactEmail': body.contactEmail,
      'brand.theme': body.uiTheme,
      'analytics.gaId': body.gaId,
      'pfs.apiBaseUrl': body.pfsApiBaseUrl ? body.pfsApiBaseUrl.replace(/\/+$/, '') : undefined,
      'pfs.webhookId': body.pfsWebhookId,
      ...(effectiveWebhookUrl !== undefined ? { 'pfs.webhookUrl': effectiveWebhookUrl } : {}),
      'quota.initialPerUser': body.initialUserQuota,
      'invite.enabled': body.inviteEnabled,
      'invite.onlyMode': body.inviteOnlyMode,
      'invite.rewardQuota': body.inviteRewardQuota,
      'links.telegram': body.telegramUrl,
      'links.forum': body.forumUrl,
      'links.homepage': body.homepageUrl,
      'oauth.github.clientId': body.oauthGithubClientId,
      'oauth.google.clientId': body.oauthGoogleClientId,
      'auth.requireGithubVerify': body.requireGithubVerify,
      'auth.githubMinAgeMonths': body.githubMinAgeMonths,
      'smtp.host': body.smtpHost,
      'smtp.port': body.smtpPort,
      'smtp.secure': body.smtpSecure,
      'smtp.user': body.smtpUser,
      'smtp.fromEmail': body.smtpFromEmail,
      'smtp.fromName': body.smtpFromName,
      'domains.suspendedNameservers': body.suspendedNameservers,
      ...(body.disabledNsPresets !== undefined
        ? { 'dns.disabledNsPresets': JSON.stringify(body.disabledNsPresets) }
        : {})
    };

    // Only overwrite secret fields when a non-empty new value is provided
    if (body.pfsApiToken && body.pfsApiToken.trim().length > 0) {
      updates['pfs.apiToken'] = body.pfsApiToken.trim();
    }
    if (body.pfsWebhookSecret && body.pfsWebhookSecret.trim().length > 0) {
      updates['pfs.webhookSecret'] = body.pfsWebhookSecret.trim();
    }
    if (body.oauthGithubClientSecret && body.oauthGithubClientSecret.trim().length > 0) {
      updates['oauth.github.clientSecret'] = body.oauthGithubClientSecret.trim();
    }
    if (body.oauthGoogleClientSecret && body.oauthGoogleClientSecret.trim().length > 0) {
      updates['oauth.google.clientSecret'] = body.oauthGoogleClientSecret.trim();
    }
    if (body.smtpPass && body.smtpPass.length > 0) {
      updates['smtp.pass'] = body.smtpPass;
    }

    await setSettings(updates);

    // If the webhook URL changed due to System URL alignment and an upstream webhook was already
    // provisioned, attempt to automatically re-register it on MyBlogs with the new aligned URL.
    let webhookSynced = false;
    let webhookSyncWarning: string | null = null;
    const finalWebhookUrl = (effectiveWebhookUrl ?? prevWebhookUrl).trim().replace(/\/+$/, '');
    if (
      finalWebhookUrl &&
      finalWebhookUrl !== prevWebhookUrl &&
      prevWebhookId &&
      nextPublicUrl !== prevPublicUrl
    ) {
      const apiBaseUrl = (await getSetting('pfs.apiBaseUrl')).trim();
      const apiToken = (await getSetting('pfs.apiToken')).trim();
      if (apiBaseUrl && apiToken) {
        try {
          const driver = await getRegistryDriver({ baseUrl: apiBaseUrl, apiToken });
          try {
            await driver.deleteWebhook(prevWebhookId);
          } catch {
            // Previous webhook may already be deleted upstream; proceed to create new one.
          }
          const created = await driver.createWebhook(finalWebhookUrl, [
            ...RECOMMENDED_PFS_WEBHOOK_EVENTS
          ]);
          await setSettings({
            'pfs.webhookId': created.webhook.id,
            'pfs.webhookSecret': created.webhook.secret,
            'pfs.webhookUrl': finalWebhookUrl
          });
          webhookSynced = true;
        } catch (err) {
          webhookSyncWarning =
            err instanceof Error
              ? `Local webhook URL aligned to ${finalWebhookUrl}, but upstream MyBlogs webhook could not be auto-updated (${err.message}). Please re-register in Webhooks settings.`
              : `Local webhook URL aligned to ${finalWebhookUrl}. Please re-register the webhook on MyBlogs.`;
        }
      }
    }

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.settings_updated',
      targetType: 'settings',
      ipAddress: clientIp(req),
      metadata: {
        keys: Object.keys(updates).filter((k) => updates[k] !== undefined),
        webhookAligned,
        webhookSynced
      }
    });

    return NextResponse.json({
      ok: true,
      webhookAligned,
      webhookSynced,
      webhookSyncWarning,
      settings: await getAdminSettingsSnapshot()
    });
  } catch (err) {
    return handleApiError(err);
  }
}
