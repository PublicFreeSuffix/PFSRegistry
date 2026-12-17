import type { WhoisContactFields } from '@/core/validation/domain';

export interface UpstreamSuffix {
  id: string;
  suffix: string;
  suffixUnicode: string;
  minLabelLength: number;
  maxLabelLength: number;
  source: 'official' | 'byos';
  visibility: 'shared' | 'private';
  dnssecAvailable: boolean;
  externalNsForbidden: boolean;
  enabled: boolean;
  ownedByViewer?: boolean;
  officialGrant?: boolean;
}

export interface UpstreamAvailability {
  available: boolean;
  label: string;
  labelUnicode: string;
  fqdn: string;
  fqdnUnicode: string;
  reason?: 'taken' | 'reserved';
  providerChecked: boolean;
}

export interface UpstreamContact {
  id: string;
  handle: string;
  label: string | null;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  province: string;
  city: string;
  address1: string | null;
  address2: string | null;
  phone: string | null;
  fax: string | null;
  verifiedAt: string | null;
}

export interface UpstreamDomain {
  id: string;
  fqdn: string;
  fqdnUnicode: string;
  labelUnicode: string;
  status: 'active' | 'expired' | 'released' | 'suspended';
  nameservers: string[];
  registeredAt: string;
  expiresAt: string;
  syncStatus: 'pending' | 'synced' | 'failed';
  suffixId: string | null;
  suffixAscii: string;
  suffixUnicode: string;
  whois?: {
    handle: string;
    firstName: string;
    lastName: string;
    email: string;
    country: string;
    province: string;
    city: string;
    address1?: string | null;
    address2?: string | null;
    phone?: string | null;
    fax?: string | null;
    verifiedAt?: string | null;
  };
}

export interface UpstreamWebhook {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  secretPrefix?: string;
  createdAt?: string;
}

export interface UpstreamRegisterPayload {
  suffixId: string;
  label: string;
  years: number;
  nameservers?: string[];
  whois: { contactId: string } | { contact: WhoisContactFields; label?: string };
  agreePfsRegistration: true;
  agreePfsAup: true;
  agreeByosRegistration?: boolean;
}

export class RegistryDriverError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502,
    public readonly code: string = 'upstream_error'
  ) {
    super(message);
    this.name = 'RegistryDriverError';
  }
}

export interface ConnectionDiagnostics {
  domainsEnabled: boolean;
  totalByosCount: number;
  activeByosCount: number;
  pendingByos: Array<{ fqdn: string; status: string }>;
  disabledActiveByos: string[];
}

export interface RegistryDriver {
  readonly name: string;

  testConnection(): Promise<{
    ok: boolean;
    suffixCount: number;
    suffixes: UpstreamSuffix[];
    diagnostics?: ConnectionDiagnostics;
    error?: string;
  }>;

  listSuffixes(): Promise<UpstreamSuffix[]>;

  checkAvailability(upstreamSuffixId: string, label: string): Promise<UpstreamAvailability>;

  registerDomain(payload: UpstreamRegisterPayload): Promise<{
    domain: UpstreamDomain;
  }>;

  getDomain(upstreamDomainId: string): Promise<UpstreamDomain>;

  updateNameservers(upstreamDomainId: string, nameservers: string[]): Promise<UpstreamDomain>;

  renewDomain(
    upstreamDomainId: string,
    months: number,
    requestId?: string
  ): Promise<{
    domain: UpstreamDomain;
    newExpiresAt: string;
    months: number;
  }>;

  listContacts(): Promise<UpstreamContact[]>;

  createContact(contact: WhoisContactFields, label?: string): Promise<UpstreamContact>;

  updateContact(
    upstreamContactId: string,
    contact: WhoisContactFields,
    label?: string
  ): Promise<{ contact: UpstreamContact; emailChanged: boolean }>;

  bindDomainContact(
    upstreamDomainId: string,
    input: { contactId: string } | { contact: WhoisContactFields; label?: string }
  ): Promise<UpstreamDomain>;

  suspendDomain(upstreamDomainId: string, reason?: string): Promise<UpstreamDomain>;

  activateDomain(upstreamDomainId: string): Promise<UpstreamDomain>;

  resendWhoisVerification(upstreamDomainId: string): Promise<{ ok: boolean }>;

  listWebhooks(): Promise<{
    webhooks: UpstreamWebhook[];
    availableEvents: string[];
  }>;

  createWebhook(
    url: string,
    events: string[]
  ): Promise<{
    webhook: { id: string; secret: string };
    message?: string;
  }>;

  deleteWebhook(webhookId: string): Promise<{ ok: boolean }>;

  testWebhook(webhookId: string): Promise<{ deliveryId: string }>;
}
