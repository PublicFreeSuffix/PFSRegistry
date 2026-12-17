import crypto from 'node:crypto';
import { and, desc, eq, ne, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  domains,
  suffixes,
  users,
  whoisContacts,
  type Domain,
  type User,
  type WhoisContact
} from '@/db/schema';
import { getRegistryDriver, RegistryDriverError } from '@/core/drivers/registry';
import { ApiError } from '@/core/auth/guards';
import { isUserGithubVerificationSatisfied } from '@/core/auth/oauth';
import { eventBus } from '@/core/events/bus';
import { ensureEventListenersRegistered } from '@/core/events/listeners';
import {
  isDomainRenewable,
  RENEWAL_EXTEND_MONTHS,
  type WhoisContactFields
} from '@/core/validation/domain';
import { getSetting } from './settings';

export async function countUserActiveDomains(userId: string): Promise<number> {
  const db = getDb();
  const row = await db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(and(eq(domains.userId, userId), ne(domains.status, 'released')))
    .get();
  return Number(row?.count ?? 0);
}

export async function countUserDomainsInSuffix(userId: string, suffixId: string): Promise<number> {
  const db = getDb();
  const row = await db
    .select({ count: sql<number>`count(*)` })
    .from(domains)
    .where(
      and(
        eq(domains.userId, userId),
        eq(domains.suffixId, suffixId),
        ne(domains.status, 'released')
      )
    )
    .get();
  return Number(row?.count ?? 0);
}

export function serializeDomain(
  row: Domain,
  contact?: WhoisContact | null,
  suffixRow?: { suffix: string; externalNsForbidden: boolean } | null
) {
  let nameservers: string[] = [];
  try {
    nameservers = JSON.parse(row.nameserversJson) as string[];
  } catch {
    nameservers = [];
  }

  return {
    id: row.id,
    userId: row.userId,
    suffixId: row.suffixId,
    suffix: suffixRow?.suffix ?? '',
    externalNsForbidden: suffixRow?.externalNsForbidden ?? false,
    upstreamDomainId: row.upstreamDomainId,
    label: row.label,
    fqdn: row.fqdn,
    fqdnUnicode: row.fqdnUnicode,
    status: row.status,
    nameservers,
    suspendReason: row.suspendReason,
    syncStatus: row.syncStatus,
    registeredAt: row.registeredAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    renewable:
      row.status !== 'suspended' && row.status !== 'released' && isDomainRenewable(row.expiresAt),
    whois: contact
      ? {
          id: contact.id,
          upstreamContactId: contact.upstreamContactId,
          handle: contact.handle,
          label: contact.label,
          firstName: contact.firstName,
          lastName: contact.lastName,
          email: contact.email,
          country: contact.country,
          province: contact.province,
          city: contact.city,
          address1: contact.address1,
          address2: contact.address2,
          phone: contact.phone,
          fax: contact.fax,
          verifiedAt: contact.verifiedAt ? contact.verifiedAt.toISOString() : null
        }
      : null
  };
}

export async function checkDomainAvailability(
  suffixId: string,
  rawLabel: string,
  _viewer?: { id: string; role: string } | null
) {
  const db = getDb();
  const suffixRow = await db.select().from(suffixes).where(eq(suffixes.id, suffixId)).get();
  if (!suffixRow || !suffixRow.enabled) {
    throw new ApiError(
      'Selected suffix is not available for registration',
      404,
      'suffix_unavailable'
    );
  }

  const label = rawLabel.trim().toLowerCase();
  if (label.length < suffixRow.minLabelLength || label.length > suffixRow.maxLabelLength) {
    throw new ApiError(
      `Domain label must be between ${suffixRow.minLabelLength} and ${suffixRow.maxLabelLength} characters`,
      400,
      'invalid_label_length'
    );
  }

  const fqdn = `${label}.${suffixRow.suffix}`;
  const localTaken = await db
    .select({ id: domains.id })
    .from(domains)
    .where(and(eq(domains.fqdn, fqdn), ne(domains.status, 'released')))
    .get();

  if (localTaken) {
    return {
      available: false,
      label,
      fqdn,
      fqdnUnicode: `${label}.${suffixRow.suffixUnicode}`,
      reason: 'taken' as const,
      suffix: {
        id: suffixRow.id,
        suffix: suffixRow.suffix,
        suffixUnicode: suffixRow.suffixUnicode,
        externalNsForbidden: suffixRow.externalNsForbidden,
        maxPerUser: suffixRow.maxPerUser
      }
    };
  }

  const driver = await getRegistryDriver();
  const result = await driver.checkAvailability(suffixRow.upstreamSuffixId, label);

  return {
    available: result.available,
    label: result.label,
    fqdn: result.fqdn,
    fqdnUnicode: result.fqdnUnicode,
    reason: result.reason,
    suffix: {
      id: suffixRow.id,
      suffix: suffixRow.suffix,
      suffixUnicode: suffixRow.suffixUnicode,
      externalNsForbidden: suffixRow.externalNsForbidden,
      maxPerUser: suffixRow.maxPerUser
    }
  };
}

export async function listUserContacts(userId: string): Promise<WhoisContact[]> {
  const db = getDb();
  return await db
    .select()
    .from(whoisContacts)
    .where(eq(whoisContacts.userId, userId))
    .orderBy(desc(whoisContacts.createdAt))
    .all();
}

export async function createLocalAndUpstreamContact(params: {
  userId: string;
  contact: WhoisContactFields;
  label?: string;
}): Promise<WhoisContact> {
  const driver = await getRegistryDriver();
  const upstream = await driver.createContact(params.contact, params.label);
  const db = getDb();
  const now = new Date();
  const id = crypto.randomUUID();

  await db
    .insert(whoisContacts)
    .values({
      id,
      userId: params.userId,
      upstreamContactId: upstream.id,
      handle: upstream.handle,
      label: upstream.label,
      firstName: upstream.firstName,
      lastName: upstream.lastName,
      email: upstream.email,
      country: upstream.country,
      province: upstream.province,
      city: upstream.city,
      address1: upstream.address1,
      address2: upstream.address2,
      phone: upstream.phone,
      fax: upstream.fax,
      verifiedAt: upstream.verifiedAt ? new Date(upstream.verifiedAt) : null,
      createdAt: now,
      updatedAt: now
    })
    .run();

  return (await db.select().from(whoisContacts).where(eq(whoisContacts.id, id)).get())!;
}

export async function registerUserDomain(params: {
  user: User;
  suffixId: string;
  label: string;
  years: number;
  nameservers?: string[];
  whois: { contactId: string } | { contact: WhoisContactFields; label?: string };
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  if (!(await isUserGithubVerificationSatisfied(params.user))) {
    throw new ApiError(
      'GitHub developer account verification is required before registering domains',
      403,
      'github_verification_required'
    );
  }
  const db = getDb();

  const suffixRow = await db.select().from(suffixes).where(eq(suffixes.id, params.suffixId)).get();
  if (!suffixRow || !suffixRow.enabled) {
    throw new ApiError('This suffix is not accepting registrations', 403, 'suffix_disabled');
  }

  const label = params.label.trim().toLowerCase();
  if (label.length < suffixRow.minLabelLength || label.length > suffixRow.maxLabelLength) {
    throw new ApiError(
      `Domain label must be between ${suffixRow.minLabelLength} and ${suffixRow.maxLabelLength} characters`,
      400,
      'invalid_label_length'
    );
  }

  // Enforce global user domain quota
  const currentTotal = await countUserActiveDomains(params.user.id);
  if (currentTotal >= params.user.domainQuota) {
    throw new ApiError(
      `Domain quota exceeded (${currentTotal}/${params.user.domainQuota})`,
      403,
      'quota_exceeded'
    );
  }

  // Enforce per-suffix max per user quota (admins exempt)
  if (
    suffixRow.maxPerUser !== null &&
    suffixRow.maxPerUser !== undefined &&
    params.user.role !== 'admin'
  ) {
    const suffixUsed = await countUserDomainsInSuffix(params.user.id, suffixRow.id);
    if (suffixUsed >= suffixRow.maxPerUser) {
      throw new ApiError(
        `Per-suffix limit reached for .${suffixRow.suffix} (${suffixUsed}/${suffixRow.maxPerUser})`,
        403,
        'suffix_quota_exceeded'
      );
    }
  }

  // Enforce NS requirement when suffix allows external NS
  if (!suffixRow.externalNsForbidden && (!params.nameservers || params.nameservers.length < 2)) {
    throw new ApiError('Please provide 2 to 4 nameservers', 400, 'nameservers_required');
  }

  // Resolve or create WHOIS Holder contact via PFS API
  let contactRow: WhoisContact;
  let newlyCreatedContact: WhoisContact | null = null;
  if ('contactId' in params.whois && params.whois.contactId) {
    const existing = await db
      .select()
      .from(whoisContacts)
      .where(
        and(
          eq(whoisContacts.userId, params.user.id),
          or(
            eq(whoisContacts.id, params.whois.contactId),
            eq(whoisContacts.upstreamContactId, params.whois.contactId)
          )
        )
      )
      .get();
    if (!existing) {
      throw new ApiError('Selected WHOIS holder was not found', 404, 'contact_not_found');
    }
    contactRow = existing;
  } else if ('contact' in params.whois && params.whois.contact) {
    contactRow = await createLocalAndUpstreamContact({
      userId: params.user.id,
      contact: params.whois.contact,
      label: params.whois.label
    });
    newlyCreatedContact = contactRow;
  } else {
    throw new ApiError('WHOIS holder information is required', 400, 'whois_required');
  }

  // Register domain upstream via PFS BYOS API
  const driver = await getRegistryDriver();
  let upstreamDomain: Awaited<ReturnType<typeof driver.registerDomain>>['domain'];
  try {
    const res = await driver.registerDomain({
      suffixId: suffixRow.upstreamSuffixId,
      label,
      years: params.years,
      ...(suffixRow.externalNsForbidden ? {} : { nameservers: params.nameservers }),
      whois: { contactId: contactRow.upstreamContactId },
      agreePfsRegistration: true,
      agreePfsAup: true,
      agreeByosRegistration: true
    });
    upstreamDomain = res.domain;
  } catch (err) {
    // Rollback/recovery aid: if we already created a WHOIS holder contact upstream & locally,
    // return its reference so the client can reuse it on retry instead of creating duplicate contacts.
    const statusCode =
      err instanceof RegistryDriverError && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : err instanceof ApiError
          ? err.statusCode
          : 502;
    const code =
      err instanceof RegistryDriverError || err instanceof ApiError
        ? err.code
        : 'upstream_registration_failed';
    const message = err instanceof Error ? err.message : 'Domain registration failed upstream';

    if (newlyCreatedContact) {
      throw new ApiError(message, statusCode, code, {
        createdContact: {
          id: newlyCreatedContact.id,
          handle: newlyCreatedContact.handle,
          label: newlyCreatedContact.label,
          firstName: newlyCreatedContact.firstName,
          lastName: newlyCreatedContact.lastName,
          email: newlyCreatedContact.email,
          country: newlyCreatedContact.country,
          province: newlyCreatedContact.province,
          city: newlyCreatedContact.city
        }
      });
    }
    throw err;
  }

  const now = new Date();
  const domainId = crypto.randomUUID();
  const registeredAt = new Date(upstreamDomain.registeredAt);
  const expiresAt = new Date(upstreamDomain.expiresAt);

  await db
    .insert(domains)
    .values({
      id: domainId,
      userId: params.user.id,
      suffixId: suffixRow.id,
      contactId: contactRow.id,
      upstreamDomainId: upstreamDomain.id,
      label,
      fqdn: upstreamDomain.fqdn,
      fqdnUnicode: upstreamDomain.fqdnUnicode,
      status: upstreamDomain.status,
      nameserversJson: JSON.stringify(upstreamDomain.nameservers),
      syncStatus: upstreamDomain.syncStatus,
      registeredAt,
      expiresAt,
      createdAt: now,
      updatedAt: now
    })
    .run();

  const saved = (await db.select().from(domains).where(eq(domains.id, domainId)).get())!;

  await eventBus.emit('domain.registered', {
    userId: params.user.id,
    userEmail: params.user.email,
    userName: params.user.name,
    domainId: saved.id,
    fqdn: saved.fqdn,
    years: params.years,
    expiresAt: saved.expiresAt.toISOString(),
    nameservers: upstreamDomain.nameservers,
    ipAddress: params.ipAddress
  });

  return serializeDomain(saved, contactRow, suffixRow);
}

export async function listUserDomains(userId: string) {
  const db = getDb();
  const rows = await db
    .select({
      domain: domains,
      contact: whoisContacts,
      suffix: suffixes
    })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(and(eq(domains.userId, userId), ne(domains.status, 'released')))
    .orderBy(desc(domains.createdAt))
    .all();

  return rows.map((r) => serializeDomain(r.domain, r.contact, r.suffix));
}

/** Resolves one of the user's domains by local id or upstream domain id. */
async function findUserDomainRow(userId: string, domainRef: string) {
  const db = getDb();
  return await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(
      and(
        eq(domains.userId, userId),
        or(eq(domains.id, domainRef), eq(domains.upstreamDomainId, domainRef))
      )
    )
    .get();
}

/** `GET /api/domains/[id]` equivalent: one domain owned by the user. */
export async function getUserDomainDetail(userId: string, domainRef: string) {
  const row = await findUserDomainRow(userId, domainRef);
  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  return serializeDomain(row.domain, row.contact, row.suffix);
}

/**
 * `PATCH /api/domains/[id]/whois` with `{ contactId }`: rebinds the domain's
 * WHOIS holder to one of the user's existing contacts (MyBlogs bind form).
 */
export async function bindUserDomainContact(params: {
  user: User;
  domainRef: string;
  contactRef: string;
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const row = await findUserDomainRow(params.user.id, params.domainRef);
  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  if (row.domain.status === 'released') {
    throw new ApiError('Released domains cannot be updated', 409, 'domain_released');
  }

  const contact = await db
    .select()
    .from(whoisContacts)
    .where(
      and(
        eq(whoisContacts.userId, params.user.id),
        or(
          eq(whoisContacts.id, params.contactRef),
          eq(whoisContacts.upstreamContactId, params.contactRef)
        )
      )
    )
    .get();
  if (!contact) {
    throw new ApiError('Selected WHOIS holder was not found', 404, 'contact_not_found');
  }

  const driver = await getRegistryDriver();
  await driver.bindDomainContact(row.domain.upstreamDomainId, {
    contactId: contact.upstreamContactId
  });

  await db
    .update(domains)
    .set({ contactId: contact.id, updatedAt: new Date() })
    .where(eq(domains.id, row.domain.id))
    .run();

  const refreshed = (await db.select().from(domains).where(eq(domains.id, row.domain.id)).get())!;

  await eventBus.emit('domain.whois_updated', {
    userId: params.user.id,
    userEmail: params.user.email,
    userName: params.user.name,
    domainId: refreshed.id,
    fqdn: refreshed.fqdn,
    handle: contact.handle,
    contactEmail: contact.email,
    ipAddress: params.ipAddress
  });

  return serializeDomain(refreshed, contact, row.suffix);
}

/**
 * `PATCH /api/domains/contacts/[id]` equivalent: updates one of the user's
 * WHOIS holder contacts (resolves local id or upstream contact id).
 */
export async function updateUserContactByRef(params: {
  user: User;
  contactRef: string;
  contact: WhoisContactFields;
  label?: string;
}): Promise<{ contact: WhoisContact; emailChanged: boolean }> {
  const db = getDb();
  const existing = await db
    .select()
    .from(whoisContacts)
    .where(
      and(
        eq(whoisContacts.userId, params.user.id),
        or(
          eq(whoisContacts.id, params.contactRef),
          eq(whoisContacts.upstreamContactId, params.contactRef)
        )
      )
    )
    .get();
  if (!existing) {
    throw new ApiError('Contact not found', 404, 'contact_not_found');
  }

  const driver = await getRegistryDriver();
  const res = await driver.updateContact(existing.upstreamContactId, params.contact, params.label);

  const now = new Date();
  await db
    .update(whoisContacts)
    .set({
      label: res.contact.label,
      firstName: res.contact.firstName,
      lastName: res.contact.lastName,
      email: res.contact.email,
      country: res.contact.country,
      province: res.contact.province,
      city: res.contact.city,
      address1: res.contact.address1,
      address2: res.contact.address2,
      phone: res.contact.phone,
      fax: res.contact.fax,
      verifiedAt: res.contact.verifiedAt ? new Date(res.contact.verifiedAt) : null,
      updatedAt: now
    })
    .where(eq(whoisContacts.id, existing.id))
    .run();

  const updated = (await db
    .select()
    .from(whoisContacts)
    .where(eq(whoisContacts.id, existing.id))
    .get())!;

  return { contact: updated, emailChanged: res.emailChanged };
}

export async function updateUserDomainNs(params: {
  user: User;
  domainId: string;
  nameservers: string[];
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const row = await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(and(eq(domains.id, params.domainId), eq(domains.userId, params.user.id)))
    .get();

  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  if (row.domain.status === 'suspended' || row.domain.status === 'released') {
    throw new ApiError(
      'Cannot update nameservers for a suspended or released domain',
      409,
      'domain_locked'
    );
  }
  if (row.domain.status === 'expired') {
    // Upstream PATCH /api/domains/[id] only accepts active domains; renew first
    throw new ApiError(
      'Expired domains cannot update nameservers — renew the domain first',
      409,
      'domain_expired'
    );
  }
  if (row.suffix?.externalNsForbidden) {
    throw new ApiError('Nameservers are managed automatically for this suffix', 403, 'ns_managed');
  }

  const driver = await getRegistryDriver();
  const updated = await driver.updateNameservers(row.domain.upstreamDomainId, params.nameservers);

  await db
    .update(domains)
    .set({
      nameserversJson: JSON.stringify(updated.nameservers),
      syncStatus: updated.syncStatus,
      updatedAt: new Date()
    })
    .where(eq(domains.id, row.domain.id))
    .run();

  const refreshed = (await db.select().from(domains).where(eq(domains.id, row.domain.id)).get())!;

  await eventBus.emit('domain.ns_updated', {
    userId: params.user.id,
    userEmail: params.user.email,
    userName: params.user.name,
    domainId: refreshed.id,
    fqdn: refreshed.fqdn,
    nameservers: updated.nameservers,
    ipAddress: params.ipAddress
  });

  return serializeDomain(refreshed, row.contact, row.suffix);
}

/**
 * Renews a domain by +12 months ONLY if remaining validity is strictly < 12 months.
 */
export async function renewUserDomain(params: {
  user: User;
  domainId: string;
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const row = await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(and(eq(domains.id, params.domainId), eq(domains.userId, params.user.id)))
    .get();

  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  if (row.domain.status === 'suspended' || row.domain.status === 'released') {
    throw new ApiError(
      'Suspended or released domains cannot be renewed',
      409,
      'domain_not_renewable'
    );
  }
  if (!isDomainRenewable(row.domain.expiresAt)) {
    throw new ApiError(
      'Domain can only be renewed when remaining validity is less than 12 months',
      409,
      'renew_too_early'
    );
  }

  const driver = await getRegistryDriver();
  const renewed = await driver.renewDomain(
    row.domain.upstreamDomainId,
    RENEWAL_EXTEND_MONTHS,
    crypto.randomUUID()
  );

  const newExpiresAt = new Date(renewed.newExpiresAt);
  await db
    .update(domains)
    .set({
      status: renewed.domain.status,
      expiresAt: newExpiresAt,
      updatedAt: new Date()
    })
    .where(eq(domains.id, row.domain.id))
    .run();

  const refreshed = (await db.select().from(domains).where(eq(domains.id, row.domain.id)).get())!;

  await eventBus.emit('domain.renewed', {
    userId: params.user.id,
    userEmail: params.user.email,
    userName: params.user.name,
    domainId: refreshed.id,
    fqdn: refreshed.fqdn,
    months: RENEWAL_EXTEND_MONTHS,
    newExpiresAt: newExpiresAt.toISOString(),
    ipAddress: params.ipAddress
  });

  return serializeDomain(refreshed, row.contact, row.suffix);
}

/**
 * Updates the WHOIS Holder contact associated with a domain via PFS API.
 */
export async function updateUserDomainWhois(params: {
  user: User;
  domainId: string;
  contact: WhoisContactFields;
  label?: string;
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const row = await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(and(eq(domains.id, params.domainId), eq(domains.userId, params.user.id)))
    .get();

  if (!row) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  if (row.domain.status === 'released') {
    throw new ApiError('Released domains cannot be updated', 409, 'domain_released');
  }

  const driver = await getRegistryDriver();
  const now = new Date();
  let updatedContact: WhoisContact;

  if (row.contact) {
    // Follow MyBlogs object model: PATCH /api/domains/contacts/[id]
    const res = await driver.updateContact(
      row.contact.upstreamContactId,
      params.contact,
      params.label
    );
    await db
      .update(whoisContacts)
      .set({
        label: res.contact.label,
        firstName: res.contact.firstName,
        lastName: res.contact.lastName,
        email: res.contact.email,
        country: res.contact.country,
        province: res.contact.province,
        city: res.contact.city,
        address1: res.contact.address1,
        address2: res.contact.address2,
        phone: res.contact.phone,
        fax: res.contact.fax,
        verifiedAt: res.contact.verifiedAt ? new Date(res.contact.verifiedAt) : null,
        updatedAt: now
      })
      .where(eq(whoisContacts.id, row.contact.id))
      .run();
    updatedContact = (await db
      .select()
      .from(whoisContacts)
      .where(eq(whoisContacts.id, row.contact.id))
      .get())!;
  } else {
    // Domain lacked a local contact record: create and bind via PATCH /api/domains/[id]/whois
    updatedContact = await createLocalAndUpstreamContact({
      userId: params.user.id,
      contact: params.contact,
      label: params.label
    });
    await driver.bindDomainContact(row.domain.upstreamDomainId, {
      contactId: updatedContact.upstreamContactId
    });
    await db
      .update(domains)
      .set({ contactId: updatedContact.id, updatedAt: now })
      .where(eq(domains.id, row.domain.id))
      .run();
  }

  const refreshed = (await db.select().from(domains).where(eq(domains.id, row.domain.id)).get())!;

  await eventBus.emit('domain.whois_updated', {
    userId: params.user.id,
    userEmail: params.user.email,
    userName: params.user.name,
    domainId: refreshed.id,
    fqdn: refreshed.fqdn,
    handle: updatedContact.handle,
    contactEmail: updatedContact.email,
    ipAddress: params.ipAddress
  });

  return serializeDomain(refreshed, updatedContact, row.suffix);
}

/**
 * Helper used by both admin domain suspension and user-ban cascading suspension.
 */
export async function suspendDomainInternal(params: {
  domain: Domain;
  actorUserId: string;
  reason?: string;
  suspendedByBan?: boolean;
  emitEmail?: boolean;
  ipAddress?: string;
}): Promise<void> {
  const db = getDb();
  const now = new Date();
  const currentNsJson = params.domain.nameserversJson;

  // 1. Prefer native upstream BYOS owner suspend API (MyBlogs >= 2026-12-16)
  let nativeSuspended = false;
  try {
    const driver = await getRegistryDriver();
    await driver.suspendDomain(params.domain.upstreamDomainId, params.reason);
    nativeSuspended = true;
  } catch (err) {
    console.warn('[domains] Native upstream suspend unavailable, trying NS fallback:', err);
  }

  // 2. Fallback: optionally push parking/hold NS to upstream PFS if configured
  if (!nativeSuspended) {
    const rawSuspendedNs = await getSetting('domains.suspendedNameservers');
    const suspendedNs = rawSuspendedNs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (suspendedNs.length >= 2) {
      try {
        const driver = await getRegistryDriver();
        await driver.updateNameservers(params.domain.upstreamDomainId, suspendedNs);
      } catch (err) {
        console.error('[domains] Failed to push suspended NS upstream:', err);
      }
    }
  }

  await db
    .update(domains)
    .set({
      status: 'suspended',
      suspendedNameserversJson: params.domain.suspendedNameserversJson || currentNsJson,
      suspendReason: params.reason ?? 'Suspended by administrator',
      suspendedByBan: Boolean(params.suspendedByBan),
      updatedAt: now
    })
    .where(eq(domains.id, params.domain.id))
    .run();

  if (params.emitEmail) {
    const owner = await db.select().from(users).where(eq(users.id, params.domain.userId)).get();
    if (owner) {
      await eventBus.emit('domain.suspended', {
        actorUserId: params.actorUserId,
        userId: owner.id,
        userEmail: owner.email,
        userName: owner.name,
        domainId: params.domain.id,
        fqdn: params.domain.fqdn,
        reason: params.reason,
        ipAddress: params.ipAddress
      });
    }
  }
}

export async function activateDomainInternal(domain: Domain): Promise<void> {
  const db = getDb();
  const now = new Date();

  let restoreNs: string[] = [];
  try {
    restoreNs = JSON.parse(
      domain.suspendedNameserversJson || domain.nameserversJson || '[]'
    ) as string[];
  } catch {
    restoreNs = [];
  }

  // 1. Prefer native upstream BYOS owner activate API (MyBlogs >= 2026-12-16)
  let nativeActivated = false;
  try {
    const driver = await getRegistryDriver();
    await driver.activateDomain(domain.upstreamDomainId);
    nativeActivated = true;
  } catch (err) {
    // If platform admin/abuse suspended the domain upstream, surface the error instead of silently ignoring
    if (err instanceof Error && err.message.includes('domain_admin_suspended')) {
      throw new ApiError(err.message, 409, 'domain_admin_suspended');
    }
    console.warn('[domains] Native upstream activate unavailable, trying NS fallback:', err);
  }

  // 2. Fallback: restore original NS if we switched to hold NS on older upstream
  if (!nativeActivated && restoreNs.length >= 2) {
    try {
      const driver = await getRegistryDriver();
      await driver.updateNameservers(domain.upstreamDomainId, restoreNs);
    } catch (err) {
      console.error('[domains] Failed to restore NS upstream:', err);
    }
  }

  await db
    .update(domains)
    .set({
      status: 'active',
      nameserversJson: restoreNs.length ? JSON.stringify(restoreNs) : domain.nameserversJson,
      suspendedNameserversJson: null,
      suspendReason: null,
      suspendedByBan: false,
      updatedAt: now
    })
    .where(eq(domains.id, domain.id))
    .run();
}

export async function resendUserDomainWhoisVerification(params: {
  user: User;
  domainId: string;
}): Promise<{ ok: boolean }> {
  const db = getDb();
  const domain = await db
    .select()
    .from(domains)
    .where(and(eq(domains.id, params.domainId), eq(domains.userId, params.user.id)))
    .get();
  if (!domain) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }
  const driver = await getRegistryDriver();
  return driver.resendWhoisVerification(domain.upstreamDomainId);
}

export async function listAllDomainsForAdmin(query?: string) {
  const db = getDb();
  const rows = await db
    .select({
      domain: domains,
      user: users,
      contact: whoisContacts,
      suffix: suffixes
    })
    .from(domains)
    .innerJoin(users, eq(domains.userId, users.id))
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .orderBy(desc(domains.createdAt))
    .all();

  const q = query?.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) =>
          r.domain.fqdn.toLowerCase().includes(q) ||
          r.user.email.toLowerCase().includes(q) ||
          r.user.name.toLowerCase().includes(q)
      )
    : rows;

  return filtered.map((r) => ({
    ...serializeDomain(r.domain, r.contact, r.suffix),
    ownerEmail: r.user.email,
    ownerName: r.user.name,
    ownerBanned: Boolean(r.user.bannedAt)
  }));
}

export async function adminUpdateDomain(params: {
  actorUserId: string;
  domainId: string;
  status?: 'active' | 'suspended' | 'expired' | 'released';
  suspendReason?: string;
  nameservers?: string[];
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const domain = await db.select().from(domains).where(eq(domains.id, params.domainId)).get();
  if (!domain) {
    throw new ApiError('Domain not found', 404, 'domain_not_found');
  }

  if (params.status === 'suspended' && domain.status !== 'suspended') {
    await suspendDomainInternal({
      domain,
      actorUserId: params.actorUserId,
      reason: params.suspendReason,
      suspendedByBan: false,
      emitEmail: true,
      ipAddress: params.ipAddress
    });
  } else if (params.status === 'active' && domain.status === 'suspended') {
    await activateDomainInternal(domain);
  } else if (params.status && params.status !== domain.status) {
    await db
      .update(domains)
      .set({ status: params.status, updatedAt: new Date() })
      .where(eq(domains.id, domain.id))
      .run();
  }

  if (params.nameservers?.length) {
    const driver = await getRegistryDriver();
    const updated = await driver.updateNameservers(domain.upstreamDomainId, params.nameservers);
    await db
      .update(domains)
      .set({
        nameserversJson: JSON.stringify(updated.nameservers),
        syncStatus: updated.syncStatus,
        updatedAt: new Date()
      })
      .where(eq(domains.id, domain.id))
      .run();
  }

  const refreshed = (await db
    .select({ domain: domains, contact: whoisContacts, suffix: suffixes })
    .from(domains)
    .leftJoin(whoisContacts, eq(domains.contactId, whoisContacts.id))
    .leftJoin(suffixes, eq(domains.suffixId, suffixes.id))
    .where(eq(domains.id, domain.id))
    .get())!;

  return serializeDomain(refreshed.domain, refreshed.contact, refreshed.suffix);
}
