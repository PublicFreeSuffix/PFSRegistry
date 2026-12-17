import { NextResponse } from 'next/server';
import { adminSettingsUpdateSchema } from '@/core/validation/domain';
import { handleApiError, requireAdmin } from '@/core/auth/guards';
import { clientIp } from '@/core/net/real-ip';
import { recordAuditLog } from '@/core/events/listeners';
import { getAdminSettingsSnapshot, setSettings } from '@/services/settings';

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

    const updates: Record<string, string | number | boolean | undefined> = {
      ...(body.appPublicUrl !== undefined
        ? { 'app.publicUrl': body.appPublicUrl.trim().replace(/\/+$/, '') }
        : {}),
      'brand.name': body.brandName,
      'brand.copyright': body.copyrightName,
      'brand.contactEmail': body.contactEmail,
      'brand.theme': body.uiTheme,
      'analytics.gaId': body.gaId,
      'pfs.apiBaseUrl': body.pfsApiBaseUrl ? body.pfsApiBaseUrl.replace(/\/+$/, '') : undefined,
      'pfs.webhookId': body.pfsWebhookId,
      'pfs.webhookUrl': body.pfsWebhookUrl,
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

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.settings_updated',
      targetType: 'settings',
      ipAddress: clientIp(req),
      metadata: { keys: Object.keys(updates).filter((k) => updates[k] !== undefined) }
    });

    return NextResponse.json({
      ok: true,
      settings: await getAdminSettingsSnapshot()
    });
  } catch (err) {
    return handleApiError(err);
  }
}
