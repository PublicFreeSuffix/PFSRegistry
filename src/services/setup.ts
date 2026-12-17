import crypto from 'node:crypto';
import type { z } from 'zod';
import { getDb } from '@/db';
import { suffixes, users } from '@/db/schema';
import { generateInviteCode } from '@/core/crypto/secrets';
import { hashPassword } from '@/core/auth/password';
import { ApiError } from '@/core/auth/guards';
import { eventBus } from '@/core/events/bus';
import { ensureEventListenersRegistered } from '@/core/events/listeners';
import { setupWizardSchema } from '@/core/validation/domain';
import { isSetupCompleted, setSettings } from './settings';

export type SetupWizardInput = z.input<typeof setupWizardSchema>;

export async function runInitialSetup(
  rawInput: SetupWizardInput,
  ipAddress?: string
): Promise<{ adminId: string; email: string }> {
  ensureEventListenersRegistered();
  const input = setupWizardSchema.parse(rawInput);

  if (await isSetupCompleted()) {
    throw new ApiError('System setup has already been completed', 409, 'setup_already_completed');
  }

  const db = getDb();
  const now = new Date();
  const adminId = crypto.randomUUID();
  const passwordHash = await hashPassword(input.adminPassword);
  const email = input.adminEmail.trim().toLowerCase();

  await db
    .insert(users)
    .values({
      id: adminId,
      email,
      name: input.adminName.trim(),
      role: 'admin',
      passwordHash,
      domainQuota: Math.max(input.initialUserQuota, 100),
      inviteCode: generateInviteCode(8),
      locale: 'en',
      lastLoginIp: ipAddress ?? null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now
    })
    .run();

  for (let i = 0; i < input.suffixes.length; i++) {
    const s = input.suffixes[i];
    await db
      .insert(suffixes)
      .values({
        id: crypto.randomUUID(),
        upstreamSuffixId: s.upstreamSuffixId,
        suffix: s.suffix.toLowerCase(),
        suffixUnicode: s.suffixUnicode,
        source: s.source,
        visibility: s.visibility === 'private' ? 'private' : 'shared',
        enabled: s.enabled,
        maxPerUser: s.maxPerUser ?? null,
        minLabelLength: s.minLabelLength,
        maxLabelLength: s.maxLabelLength,
        externalNsForbidden: s.externalNsForbidden,
        dnssecAvailable: s.dnssecAvailable,
        sortOrder: (i + 1) * 10,
        createdAt: now,
        updatedAt: now
      })
      .onConflictDoNothing()
      .run();
  }

  const webhookUrlTrimmed = (input.pfsWebhookUrl || '').trim().replace(/\/+$/, '');
  const derivedPublicUrl = webhookUrlTrimmed.endsWith('/api/webhooks/pfs')
    ? webhookUrlTrimmed.slice(0, -'/api/webhooks/pfs'.length)
    : '';

  await setSettings({
    ...(derivedPublicUrl ? { 'app.publicUrl': derivedPublicUrl } : {}),
    'brand.name': input.brandName,
    'brand.copyright': input.copyrightName,
    'brand.contactEmail': input.contactEmail || input.smtpFromEmail || email,
    'pfs.apiBaseUrl': input.pfsApiBaseUrl.replace(/\/+$/, ''),
    'pfs.apiToken': input.pfsApiToken,
    'pfs.webhookSecret': input.pfsWebhookSecret || '',
    'pfs.webhookId': input.pfsWebhookId || '',
    'pfs.webhookUrl': webhookUrlTrimmed,
    'quota.initialPerUser': input.initialUserQuota,
    'invite.enabled': input.inviteEnabled,
    'invite.onlyMode': input.inviteOnlyMode,
    'invite.rewardQuota': input.inviteRewardQuota,
    'links.telegram': input.telegramUrl,
    'links.forum': input.forumUrl,
    'links.homepage': input.homepageUrl,
    'smtp.host': input.smtpHost || '',
    'smtp.port': input.smtpPort ?? 443,
    'smtp.secure': Boolean(input.smtpSecure),
    'smtp.user': input.smtpUser || '',
    'smtp.pass': input.smtpPass || '',
    'smtp.fromEmail': input.smtpFromEmail || '',
    'smtp.fromName': input.smtpFromName || input.brandName,
    'app.setupCompleted': true
  });

  await eventBus.emit('user.registered', {
    userId: adminId,
    email,
    name: input.adminName.trim(),
    quota: Math.max(input.initialUserQuota, 100),
    provider: 'setup',
    ipAddress
  });

  return { adminId, email };
}
