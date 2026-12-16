import crypto from 'node:crypto';
import type { WhoisContactFields } from '@/core/validation/domain';
import {
  RegistryDriverError,
  type RegistryDriver,
  type UpstreamAvailability,
  type UpstreamContact,
  type UpstreamDomain,
  type UpstreamRegisterPayload,
  type UpstreamSuffix,
  type UpstreamWebhook
} from './types';
import { RECOMMENDED_PFS_WEBHOOK_EVENTS } from '@/core/webhooks/pfs-verify';

/**
 * In-memory mock RegistryDriver for automated testing and local sandbox development.
 */
export class MockRegistryDriver implements RegistryDriver {
  readonly name = 'mock';
  public suffixes: UpstreamSuffix[];
  public contacts = new Map<string, UpstreamContact>();
  public domains = new Map<string, UpstreamDomain>();
  public webhooks = new Map<string, UpstreamWebhook & { secret: string }>();
  public reservedLabels = new Set(['admin', 'www', 'mail', 'root', 'api', 'nic']);

  constructor(initialSuffixes?: UpstreamSuffix[]) {
    this.suffixes = initialSuffixes ?? [
      {
        id: '11111111-1111-4111-8111-111111111111',
        suffix: 'free.example.org',
        suffixUnicode: 'free.example.org',
        minLabelLength: 1,
        maxLabelLength: 63,
        source: 'byos',
        visibility: 'private',
        dnssecAvailable: false,
        externalNsForbidden: false,
        enabled: true
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        suffix: 'dev.example.net',
        suffixUnicode: 'dev.example.net',
        minLabelLength: 2,
        maxLabelLength: 63,
        source: 'byos',
        visibility: 'shared',
        dnssecAvailable: false,
        externalNsForbidden: false,
        enabled: true
      }
    ];
  }

  async testConnection() {
    return {
      ok: true,
      suffixCount: this.suffixes.length,
      suffixes: this.suffixes
    };
  }

  async listSuffixes(): Promise<UpstreamSuffix[]> {
    return [...this.suffixes];
  }

  async checkAvailability(upstreamSuffixId: string, label: string): Promise<UpstreamAvailability> {
    const suffix = this.suffixes.find((s) => s.id === upstreamSuffixId);
    if (!suffix) {
      throw new RegistryDriverError('Suffix not found', 404, 'suffix_not_found');
    }
    const clean = label.trim().toLowerCase();
    const fqdn = `${clean}.${suffix.suffix}`;
    if (this.reservedLabels.has(clean)) {
      return {
        available: false,
        label: clean,
        labelUnicode: clean,
        fqdn,
        fqdnUnicode: fqdn,
        reason: 'reserved',
        providerChecked: true
      };
    }
    const taken = Array.from(this.domains.values()).some(
      (d) => d.fqdn === fqdn && d.status !== 'released'
    );
    return {
      available: !taken,
      label: clean,
      labelUnicode: clean,
      fqdn,
      fqdnUnicode: fqdn,
      ...(taken ? { reason: 'taken' as const } : {}),
      providerChecked: true
    };
  }

  async registerDomain(payload: UpstreamRegisterPayload): Promise<{ domain: UpstreamDomain }> {
    const suffix = this.suffixes.find((s) => s.id === payload.suffixId);
    if (!suffix) {
      throw new RegistryDriverError('Suffix not found', 404, 'suffix_not_found');
    }
    const check = await this.checkAvailability(payload.suffixId, payload.label);
    if (!check.available) {
      throw new RegistryDriverError(
        `Domain is ${check.reason ?? 'unavailable'}`,
        409,
        check.reason === 'reserved' ? 'domain_reserved' : 'domain_taken'
      );
    }

    let contact: UpstreamContact;
    if ('contactId' in payload.whois) {
      const existing = this.contacts.get(payload.whois.contactId);
      if (!existing) {
        throw new RegistryDriverError('WHOIS contact not found', 404, 'contact_not_found');
      }
      contact = existing;
    } else {
      contact = await this.createContact(payload.whois.contact, payload.whois.label);
    }

    const now = new Date();
    const expires = new Date(now);
    expires.setFullYear(expires.getFullYear() + payload.years);

    const id = crypto.randomUUID();
    const domain: UpstreamDomain = {
      id,
      fqdn: check.fqdn,
      fqdnUnicode: check.fqdnUnicode,
      labelUnicode: check.labelUnicode,
      status: 'active',
      nameservers: payload.nameservers ?? ['a.ns.fs5.net', 'b.ns.fs5.net'],
      registeredAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      syncStatus: 'synced',
      suffixId: suffix.id,
      suffixAscii: suffix.suffix,
      suffixUnicode: suffix.suffixUnicode,
      whois: {
        handle: contact.handle,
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
        verifiedAt: contact.verifiedAt
      }
    };
    this.domains.set(id, domain);
    return { domain };
  }

  async getDomain(upstreamDomainId: string): Promise<UpstreamDomain> {
    const domain = this.domains.get(upstreamDomainId);
    if (!domain) {
      throw new RegistryDriverError('Domain not found', 404, 'domain_not_found');
    }
    return domain;
  }

  async updateNameservers(
    upstreamDomainId: string,
    nameservers: string[]
  ): Promise<UpstreamDomain> {
    const domain = await this.getDomain(upstreamDomainId);
    domain.nameservers = [...nameservers];
    domain.syncStatus = 'synced';
    return domain;
  }

  async renewDomain(
    upstreamDomainId: string,
    months: number
  ): Promise<{ domain: UpstreamDomain; newExpiresAt: string; months: number }> {
    const domain = await this.getDomain(upstreamDomainId);
    const nextExp = new Date(domain.expiresAt);
    nextExp.setMonth(nextExp.getMonth() + months);
    domain.expiresAt = nextExp.toISOString();
    return { domain, newExpiresAt: domain.expiresAt, months };
  }

  async listContacts(): Promise<UpstreamContact[]> {
    return Array.from(this.contacts.values());
  }

  async createContact(contact: WhoisContactFields, label?: string): Promise<UpstreamContact> {
    const id = crypto.randomUUID();
    const handle = `A${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 7)}-PFS`;
    const created: UpstreamContact = {
      id,
      handle,
      label: label ?? null,
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      country: contact.country,
      province: contact.province,
      city: contact.city,
      address1: contact.address1 ?? null,
      address2: contact.address2 ?? null,
      phone: contact.phone ?? null,
      fax: contact.fax ?? null,
      verifiedAt: null
    };
    this.contacts.set(id, created);
    return created;
  }

  async updateContact(
    upstreamContactId: string,
    contact: WhoisContactFields,
    label?: string
  ): Promise<{ contact: UpstreamContact; emailChanged: boolean }> {
    const existing = this.contacts.get(upstreamContactId);
    if (!existing) {
      throw new RegistryDriverError('Contact not found', 404, 'contact_not_found');
    }
    const emailChanged = existing.email.trim().toLowerCase() !== contact.email.trim().toLowerCase();
    const updated: UpstreamContact = {
      ...existing,
      label: label !== undefined ? label : existing.label,
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      country: contact.country,
      province: contact.province,
      city: contact.city,
      address1: contact.address1 ?? null,
      address2: contact.address2 ?? null,
      phone: contact.phone ?? null,
      fax: contact.fax ?? null,
      verifiedAt: emailChanged ? null : existing.verifiedAt
    };
    this.contacts.set(upstreamContactId, updated);
    return { contact: updated, emailChanged };
  }

  async bindDomainContact(
    upstreamDomainId: string,
    input: { contactId: string } | { contact: WhoisContactFields; label?: string }
  ): Promise<UpstreamDomain> {
    const domain = await this.getDomain(upstreamDomainId);
    const contact =
      'contactId' in input
        ? this.contacts.get(input.contactId)
        : await this.createContact(input.contact, input.label);
    if (!contact) {
      throw new RegistryDriverError('Contact not found', 404, 'contact_not_found');
    }
    domain.whois = {
      handle: contact.handle,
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
      verifiedAt: contact.verifiedAt
    };
    return domain;
  }

  async suspendDomain(upstreamDomainId: string): Promise<UpstreamDomain> {
    const domain = await this.getDomain(upstreamDomainId);
    domain.status = 'suspended';
    return domain;
  }

  async activateDomain(upstreamDomainId: string): Promise<UpstreamDomain> {
    const domain = await this.getDomain(upstreamDomainId);
    domain.status = 'active';
    return domain;
  }

  async resendWhoisVerification(upstreamDomainId: string): Promise<{ ok: boolean }> {
    await this.getDomain(upstreamDomainId);
    return { ok: true };
  }

  async listWebhooks(): Promise<{
    webhooks: UpstreamWebhook[];
    availableEvents: string[];
  }> {
    return {
      webhooks: Array.from(this.webhooks.values()).map(({ secret, ...rest }) => ({
        ...rest,
        secretPrefix: secret.slice(0, 8)
      })),
      availableEvents: [...RECOMMENDED_PFS_WEBHOOK_EVENTS]
    };
  }

  async createWebhook(
    url: string,
    events: string[]
  ): Promise<{ webhook: { id: string; secret: string }; message?: string }> {
    const normalized = url.trim().toLowerCase();
    for (const existing of this.webhooks.values()) {
      if (existing.url.trim().toLowerCase() === normalized) {
        throw new RegistryDriverError('Endpoint already registered', 409, 'conflict');
      }
    }
    const id = crypto.randomUUID();
    const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    this.webhooks.set(id, {
      id,
      url: url.trim(),
      events: [...new Set(events)],
      active: true,
      secret,
      createdAt: new Date().toISOString()
    });
    return { webhook: { id, secret }, message: 'Secret shown once' };
  }

  async deleteWebhook(webhookId: string): Promise<{ ok: boolean }> {
    if (!this.webhooks.delete(webhookId)) {
      throw new RegistryDriverError('Webhook not found', 404, 'not_found');
    }
    return { ok: true };
  }

  async testWebhook(webhookId: string): Promise<{ deliveryId: string }> {
    if (!this.webhooks.has(webhookId)) {
      throw new RegistryDriverError('Webhook not found', 404, 'not_found');
    }
    return { deliveryId: crypto.randomUUID() };
  }
}
