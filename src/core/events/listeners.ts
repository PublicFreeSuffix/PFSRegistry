import crypto from 'node:crypto';
import { getDb } from '@/db';
import { auditLogs } from '@/db/schema';
import {
  buildAccountBannedEmail,
  buildDomainRegisteredEmail,
  buildDomainRenewedEmail,
  buildDomainSuspendedEmail,
  buildDomainUpdatedEmail,
  buildReferralRewardEmail,
  buildWelcomeEmail,
  sendMail
} from '@/core/drivers/mail';
import { eventBus } from './bus';

const globalForListeners = globalThis as unknown as {
  __pfsEventListenersRegistered?: boolean;
};

export async function recordAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const db = getDb();
    await db
      .insert(auditLogs)
      .values({
        id: crypto.randomUUID(),
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        targetType: params.targetType ?? null,
        targetId: params.targetId ?? null,
        ipAddress: params.ipAddress ?? null,
        metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
        createdAt: new Date()
      })
      .run();
  } catch (err) {
    console.error('[audit] Failed to write audit log:', err);
  }
}

export function ensureEventListenersRegistered(): void {
  if (globalForListeners.__pfsEventListenersRegistered) return;
  globalForListeners.__pfsEventListenersRegistered = true;

  eventBus.on('user.registered', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.userId,
      action: 'user.registered',
      targetType: 'user',
      targetId: ev.userId,
      ipAddress: ev.ipAddress,
      metadata: { provider: ev.provider, quota: ev.quota }
    });
    if (ev.provider !== 'setup') {
      const tpl = await buildWelcomeEmail({ name: ev.name, quota: ev.quota });
      await sendMail({ to: ev.email, template: 'welcome', ...tpl });
    }
  });

  eventBus.on('referral.completed', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.inviteeId,
      action: 'referral.completed',
      targetType: 'user',
      targetId: ev.inviterId,
      metadata: { rewardQuota: ev.rewardQuota }
    });
    const [inviterTpl, inviteeTpl] = await Promise.all([
      buildReferralRewardEmail({
        name: ev.inviterName,
        rewardQuota: ev.rewardQuota,
        newTotalQuota: ev.inviterNewQuota,
        role: 'inviter'
      }),
      buildReferralRewardEmail({
        name: ev.inviteeName,
        rewardQuota: ev.rewardQuota,
        newTotalQuota: ev.inviteeNewQuota,
        role: 'invitee'
      })
    ]);
    await Promise.all([
      sendMail({ to: ev.inviterEmail, template: 'referral_reward_inviter', ...inviterTpl }),
      sendMail({ to: ev.inviteeEmail, template: 'referral_reward_invitee', ...inviteeTpl })
    ]);
  });

  eventBus.on('domain.registered', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.userId,
      action: 'domain.registered',
      targetType: 'domain',
      targetId: ev.domainId,
      ipAddress: ev.ipAddress,
      metadata: { fqdn: ev.fqdn, years: ev.years }
    });
    const tpl = await buildDomainRegisteredEmail({
      name: ev.userName,
      fqdn: ev.fqdn,
      years: ev.years,
      expiresAt: ev.expiresAt,
      nameservers: ev.nameservers
    });
    await sendMail({ to: ev.userEmail, template: 'domain_registered', ...tpl });
  });

  eventBus.on('domain.renewed', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.userId,
      action: 'domain.renewed',
      targetType: 'domain',
      targetId: ev.domainId,
      ipAddress: ev.ipAddress,
      metadata: { fqdn: ev.fqdn, months: ev.months, newExpiresAt: ev.newExpiresAt }
    });
    const tpl = await buildDomainRenewedEmail({
      name: ev.userName,
      fqdn: ev.fqdn,
      months: ev.months,
      newExpiresAt: ev.newExpiresAt
    });
    await sendMail({ to: ev.userEmail, template: 'domain_renewed', ...tpl });
  });

  eventBus.on('domain.ns_updated', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.userId,
      action: 'domain.ns_updated',
      targetType: 'domain',
      targetId: ev.domainId,
      ipAddress: ev.ipAddress,
      metadata: { fqdn: ev.fqdn, nameservers: ev.nameservers }
    });
    const tpl = await buildDomainUpdatedEmail({
      name: ev.userName,
      fqdn: ev.fqdn,
      changeType: 'nameservers',
      summary: ev.nameservers.join(', ')
    });
    await sendMail({ to: ev.userEmail, template: 'domain_ns_updated', ...tpl });
  });

  eventBus.on('domain.whois_updated', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.userId,
      action: 'domain.whois_updated',
      targetType: 'domain',
      targetId: ev.domainId,
      ipAddress: ev.ipAddress,
      metadata: { fqdn: ev.fqdn, handle: ev.handle }
    });
    const tpl = await buildDomainUpdatedEmail({
      name: ev.userName,
      fqdn: ev.fqdn,
      changeType: 'whois',
      summary: `${ev.handle} (${ev.contactEmail})`
    });
    await sendMail({ to: ev.userEmail, template: 'domain_whois_updated', ...tpl });
  });

  eventBus.on('domain.suspended', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.actorUserId,
      action: 'domain.suspended',
      targetType: 'domain',
      targetId: ev.domainId,
      ipAddress: ev.ipAddress,
      metadata: { fqdn: ev.fqdn, reason: ev.reason }
    });
    const tpl = await buildDomainSuspendedEmail({
      name: ev.userName,
      fqdn: ev.fqdn,
      reason: ev.reason
    });
    await sendMail({ to: ev.userEmail, template: 'domain_suspended', ...tpl });
  });

  eventBus.on('user.banned', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.actorUserId,
      action: 'user.banned',
      targetType: 'user',
      targetId: ev.userId,
      ipAddress: ev.ipAddress,
      metadata: { reason: ev.reason, suspendedDomainsCount: ev.suspendedDomainsCount }
    });
    const tpl = await buildAccountBannedEmail({
      name: ev.userName,
      reason: ev.reason,
      suspendedDomainsCount: ev.suspendedDomainsCount
    });
    await sendMail({ to: ev.userEmail, template: 'account_banned', ...tpl });
  });

  eventBus.on('user.unbanned', async (ev) => {
    await recordAuditLog({
      actorUserId: ev.actorUserId,
      action: 'user.unbanned',
      targetType: 'user',
      targetId: ev.userId,
      ipAddress: ev.ipAddress
    });
  });
}
