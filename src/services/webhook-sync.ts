import crypto from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains, emailLogs, suffixes, users, webhookDeliveries, whoisContacts } from '@/db/schema';
import { getRegistryDriver } from '@/core/drivers/registry';
import {
  buildDomainActivatedEmail,
  buildDomainExpiredEmail,
  buildDomainExpiringReminderEmail,
  buildDomainReleasedEmail,
  buildDomainSuspendedEmail,
  sendMail
} from '@/core/drivers/mail';
import { ApiError } from '@/core/auth/guards';
import { serializeDomain } from './domains';

export interface PfsWebhookEnvelope {
  deliveryId: string;
  event: string;
  data: Record<string, unknown>;
}

export interface WebhookProcessResult {
  status: 'processed' | 'ignored' | 'duplicate';
  summary?: string;
}

/**
 * Pulls the latest authoritative state of a single domain from upstream PFS
 * and reconciles local `domains` + `whois_contacts` rows.
 */
export async function syncSingleDomainFromUpstream(domainId: string) {
  const db = getDb();
  const row = await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(eq(domains.id, domainId))
    .get();

  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }

  const driver = await getRegistryDriver();
  const upstream = await driver.getDomain(row.domain.upstreamDomainId);
  const now = new Date();

  const nextExpiresAt = new Date(upstream.expiresAt);
  const nextNameserversJson = JSON.stringify(upstream.nameservers);
  const changed =
    row.domain.status !== upstream.status ||
    row.domain.expiresAt.getTime() !== nextExpiresAt.getTime() ||
    row.domain.nameserversJson !== nextNameserversJson ||
    row.domain.syncStatus !== upstream.syncStatus;

  await db
    .update(domains)
    .set({
      status: upstream.status,
      expiresAt: nextExpiresAt,
      nameserversJson: nextNameserversJson,
      syncStatus: upstream.syncStatus,
      ...(upstream.status === 'active' ? { suspendReason: null, suspendedByBan: false } : {}),
      updatedAt: now
    })
    .where(eq(domains.id, row.domain.id))
    .run();

  if (row.contact && upstream.whois) {
    await db
      .update(whoisContacts)
      .set({
        firstName: upstream.whois.firstName,
        lastName: upstream.whois.lastName,
        email: upstream.whois.email,
        country: upstream.whois.country,
        province: upstream.whois.province,
        city: upstream.whois.city,
        address1: upstream.whois.address1 ?? null,
        address2: upstream.whois.address2 ?? null,
        phone: upstream.whois.phone ?? null,
        fax: upstream.whois.fax ?? null,
        verifiedAt: upstream.whois.verifiedAt ? new Date(upstream.whois.verifiedAt) : null,
        updatedAt: now
      })
      .where(eq(whoisContacts.id, row.contact.id))
      .run();
  }

  const refreshed = (await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(eq(domains.id, row.domain.id))
    .get())!;

  return {
    changed,
    domain: serializeDomain(refreshed.domain, refreshed.contact, refreshed.suffix)
  };
}

/**
 * Batch reconciliation of all non-released local domains against upstream PFS.
 */
export async function reconcileAllDomainsFromUpstream(): Promise<{
  total: number;
  updated: number;
  failed: number;
}> {
  const db = getDb();
  const activeRows = await db
    .select({ id: domains.id })
    .from(domains)
    .where(ne(domains.status, 'released'))
    .all();

  let updated = 0;
  let failed = 0;

  for (const row of activeRows) {
    try {
      const res = await syncSingleDomainFromUpstream(row.id);
      if (res.changed) updated++;
    } catch (err) {
      failed++;
      console.error(`[sync] Failed to reconcile domain ${row.id}:`, err);
    }
  }

  return { total: activeRows.length, updated, failed };
}

/**
 * Processes an authenticated inbound PFS webhook event idempotently by `deliveryId`.
 */
export async function processPfsWebhookEvent(
  envelope: PfsWebhookEnvelope
): Promise<WebhookProcessResult> {
  const db = getDb();
  const now = new Date();

  // 1. Idempotency check by deliveryId
  const existingDelivery = await db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.deliveryId, envelope.deliveryId))
    .get();

  if (existingDelivery) {
    return { status: 'duplicate' };
  }

  const recordDelivery = async (
    status: 'processed' | 'ignored' | 'failed',
    summary?: string,
    error?: string
  ) => {
    await db
      .insert(webhookDeliveries)
      .values({
        id: crypto.randomUUID(),
        deliveryId: envelope.deliveryId,
        event: envelope.event,
        status,
        summary: summary ?? null,
        error: error ?? null,
        createdAt: now
      })
      .onConflictDoNothing()
      .run();
  };

  const data = envelope.data ?? {};
  const upstreamDomainId = typeof data.domainId === 'string' ? data.domainId : null;
  const upstreamContactId = typeof data.contactId === 'string' ? data.contactId : null;

  try {
    // Ping / health test delivery from MyBlogs POST /api/me/webhooks/[id]/test
    if (envelope.event === 'ping') {
      await recordDelivery('processed', 'Webhook ping verified');
      return { status: 'processed', summary: 'Webhook ping verified' };
    }

    // Contact-level events
    if (envelope.event === 'domain:contactVerified' && upstreamContactId) {
      const contact = await db
        .select()
        .from(whoisContacts)
        .where(eq(whoisContacts.upstreamContactId, upstreamContactId))
        .get();
      if (!contact) {
        await recordDelivery('ignored', `Unknown upstream contact ${upstreamContactId}`);
        return { status: 'ignored' };
      }
      await db
        .update(whoisContacts)
        .set({ verifiedAt: now, updatedAt: now })
        .where(eq(whoisContacts.id, contact.id))
        .run();
      await recordDelivery('processed', `Verified contact ${contact.handle}`);
      return { status: 'processed', summary: `Verified ${contact.handle}` };
    }

    if (envelope.event === 'domain:contactUpdated' && upstreamContactId) {
      const contact = await db
        .select()
        .from(whoisContacts)
        .where(eq(whoisContacts.upstreamContactId, upstreamContactId))
        .get();
      if (!contact) {
        await recordDelivery('ignored', `Unknown upstream contact ${upstreamContactId}`);
        return { status: 'ignored' };
      }
      if (data.emailChanged === true) {
        await db
          .update(whoisContacts)
          .set({ verifiedAt: null, updatedAt: now })
          .where(eq(whoisContacts.id, contact.id))
          .run();
      }
      await recordDelivery('processed', `Updated contact ${contact.handle}`);
      return { status: 'processed', summary: `Updated ${contact.handle}` };
    }

    if (envelope.event === 'domain:contactDeleted' && upstreamContactId) {
      const contact = await db
        .select()
        .from(whoisContacts)
        .where(eq(whoisContacts.upstreamContactId, upstreamContactId))
        .get();
      if (!contact) {
        await recordDelivery('ignored', `Unknown upstream contact ${upstreamContactId}`);
        return { status: 'ignored' };
      }
      await recordDelivery('processed', `Upstream contact ${contact.handle} deleted`);
      return { status: 'processed', summary: `Upstream deleted ${contact.handle}` };
    }

    // Domain-level events
    if (!upstreamDomainId) {
      await recordDelivery('ignored', `Event ${envelope.event} has no domainId`);
      return { status: 'ignored' };
    }

    const domainRow = await db
      .select()
      .from(domains)
      .where(eq(domains.upstreamDomainId, upstreamDomainId))
      .get();

    if (!domainRow) {
      await recordDelivery('ignored', `Domain ${upstreamDomainId} not tracked locally`);
      return { status: 'ignored' };
    }

    const owner = await db.select().from(users).where(eq(users.id, domainRow.userId)).get();

    switch (envelope.event) {
      case 'domain:suspended': {
        const wasSuspended = domainRow.status === 'suspended';
        const upstreamReason =
          typeof data.reason === 'string' && data.reason.trim() ? data.reason.trim() : '';
        await db
          .update(domains)
          .set({
            status: 'suspended',
            suspendReason:
              upstreamReason ||
              domainRow.suspendReason ||
              'Suspended by upstream registry / policy',
            updatedAt: now
          })
          .where(eq(domains.id, domainRow.id))
          .run();
        if (!wasSuspended && owner) {
          const tpl = await buildDomainSuspendedEmail({
            name: owner.name,
            fqdn: domainRow.fqdnUnicode,
            reason: upstreamReason || 'Suspended by upstream registry / abuse policy'
          });
          await sendMail({ to: owner.email, template: 'domain_suspended_webhook', ...tpl });
        }
        await recordDelivery('processed', `Suspended ${domainRow.fqdn}`);
        return { status: 'processed', summary: `Suspended ${domainRow.fqdn}` };
      }

      case 'domain:activated': {
        const wasActive = domainRow.status === 'active';
        await db
          .update(domains)
          .set({
            status: 'active',
            suspendReason: null,
            suspendedByBan: false,
            updatedAt: now
          })
          .where(eq(domains.id, domainRow.id))
          .run();
        if (!wasActive && owner) {
          const tpl = await buildDomainActivatedEmail({
            name: owner.name,
            fqdn: domainRow.fqdnUnicode
          });
          await sendMail({ to: owner.email, template: 'domain_activated_webhook', ...tpl });
        }
        await recordDelivery('processed', `Activated ${domainRow.fqdn}`);
        return { status: 'processed', summary: `Activated ${domainRow.fqdn}` };
      }

      case 'domain:expired': {
        const wasExpired = domainRow.status === 'expired';
        const nextExp =
          typeof data.expiresAt === 'string' ? new Date(data.expiresAt) : domainRow.expiresAt;
        await db
          .update(domains)
          .set({ status: 'expired', expiresAt: nextExp, updatedAt: now })
          .where(eq(domains.id, domainRow.id))
          .run();
        if (!wasExpired && owner) {
          const tpl = await buildDomainExpiredEmail({
            name: owner.name,
            fqdn: domainRow.fqdnUnicode,
            expiresAt: nextExp.toISOString()
          });
          await sendMail({ to: owner.email, template: 'domain_expired_webhook', ...tpl });
        }
        await recordDelivery('processed', `Expired ${domainRow.fqdn}`);
        return { status: 'processed', summary: `Expired ${domainRow.fqdn}` };
      }

      case 'domain:released':
      case 'domain:deleted': {
        const wasReleased = domainRow.status === 'released';
        await db
          .update(domains)
          .set({ status: 'released', updatedAt: now })
          .where(eq(domains.id, domainRow.id))
          .run();
        if (!wasReleased && owner) {
          const tpl = await buildDomainReleasedEmail({
            name: owner.name,
            fqdn: domainRow.fqdnUnicode
          });
          await sendMail({ to: owner.email, template: 'domain_released_webhook', ...tpl });
        }
        await recordDelivery('processed', `Released ${domainRow.fqdn}`);
        return { status: 'processed', summary: `Released ${domainRow.fqdn}` };
      }

      case 'domain:nsChanged': {
        if (Array.isArray(data.nameservers) && data.nameservers.length > 0) {
          const nsList = data.nameservers.filter((v): v is string => typeof v === 'string');
          await db
            .update(domains)
            .set({ nameserversJson: JSON.stringify(nsList), syncStatus: 'synced', updatedAt: now })
            .where(eq(domains.id, domainRow.id))
            .run();
        }
        await recordDelivery('processed', `Updated NS for ${domainRow.fqdn}`);
        return { status: 'processed', summary: `Updated NS for ${domainRow.fqdn}` };
      }

      case 'domain:renewed':
      case 'domain:transferred':
      case 'domain:contactChanged': {
        await syncSingleDomainFromUpstream(domainRow.id).catch(() => {});
        await recordDelivery('processed', `Synced ${domainRow.fqdn} on ${envelope.event}`);
        return { status: 'processed', summary: `Synced ${domainRow.fqdn}` };
      }

      default:
        await recordDelivery('ignored', `Unhandled event ${envelope.event}`);
        return { status: 'ignored' };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook processing failed';
    await recordDelivery('failed', undefined, msg);
    throw err;
  }
}

const EXPIRY_REMINDER_THRESHOLDS = [30, 7, 1] as const;

/**
 * Scans active domains expiring within 30 / 7 / 1 days and sends idempotent reminder emails.
 */
export async function sendExpiryReminders(now = new Date()): Promise<{
  checked: number;
  sent: number;
}> {
  const db = getDb();
  const activeDomains = await db
    .select({ domain: domains, owner: users })
    .from(domains)
    .innerJoin(users, eq(domains.userId, users.id))
    .where(eq(domains.status, 'active'))
    .all();

  let sent = 0;

  for (const { domain, owner } of activeDomains) {
    if (owner.bannedAt) continue;
    const msLeft = domain.expiresAt.getTime() - now.getTime();
    if (msLeft <= 0) continue;
    const daysLeft = Math.ceil(msLeft / 86_400_000);

    const matchedThreshold = EXPIRY_REMINDER_THRESHOLDS.find((t) => daysLeft <= t);
    if (!matchedThreshold) continue;

    // Pick the tightest threshold (1 -> 7 -> 30)
    const tightest = daysLeft <= 1 ? 1 : daysLeft <= 7 ? 7 : 30;
    const expiryDateTag = domain.expiresAt.toISOString().slice(0, 10);
    const templateKey = `domain_expiring_${tightest}d:${domain.id}:${expiryDateTag}`;

    const alreadySent = await db
      .select({ id: emailLogs.id })
      .from(emailLogs)
      .where(and(eq(emailLogs.template, templateKey), eq(emailLogs.status, 'sent')))
      .get();

    if (alreadySent) continue;

    const tpl = await buildDomainExpiringReminderEmail({
      name: owner.name,
      fqdn: domain.fqdnUnicode,
      daysRemaining: daysLeft,
      expiresAt: domain.expiresAt.toISOString().slice(0, 10)
    });

    const result = await sendMail({
      to: owner.email,
      template: templateKey,
      ...tpl
    });

    if (result.status === 'sent') sent++;
  }

  return { checked: activeDomains.length, sent };
}
