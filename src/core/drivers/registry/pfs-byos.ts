import type { WhoisContactFields } from '@/core/validation/domain';
import {
  RegistryDriverError,
  type ConnectionDiagnostics,
  type RegistryDriver,
  type UpstreamAvailability,
  type UpstreamContact,
  type UpstreamDomain,
  type UpstreamRegisterPayload,
  type UpstreamSuffix,
  type UpstreamWebhook
} from './types';

export interface PfsByosConfig {
  baseUrl: string;
  apiToken: string;
  timeoutMs?: number;
}

interface ByosDomainRecord {
  id: string;
  fqdn: string;
  status: 'pending_ns' | 'pending_review' | 'active' | 'rejected' | 'expired' | 'withdrawn';
  mode: 'shared' | 'private';
  officialGrant?: boolean;
}

/**
 * PFS BYOS Subregistry Driver — integrates with MyBlogs `/api/domains/*` REST API
 * using `Authorization: Bearer mbt_...`.
 *
 * Suffix discovery strictly returns ONLY suffixes authorized for this PFS account:
 *  1. Active BYOS suffixes owned by the Bearer account (`GET /api/domains/byos` where `status === 'active'`)
 *  2. Exclusively granted private suffixes (official or BYOS with `visibility === 'private'`
 *     and `ownerUserId === viewer`, identified by diffing authenticated vs anonymous `GET /api/domains/suffixes`).
 *
 * Public community suffixes owned by the platform or other users are NEVER imported.
 */
export class PfsByosDriver implements RegistryDriver {
  readonly name = 'pfs-byos';
  private readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;

  constructor(config: PfsByosConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiToken = config.apiToken.trim();
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    options?: { anonymous?: boolean }
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      };
      if (!options?.anonymous) {
        headers.Authorization = `Bearer ${this.apiToken}`;
      }

      const res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
        cache: 'no-store'
      });

      const text = await res.text();
      let json: Record<string, unknown> | null = null;
      try {
        json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
      } catch {
        json = null;
      }

      if (!res.ok) {
        const errCode =
          (typeof json?.code === 'string' && json.code) ||
          (typeof json?.error === 'string' && json.error) ||
          `http_${res.status}`;
        const errMsg =
          (typeof json?.message === 'string' && json.message) ||
          (typeof json?.error === 'string' && json.error) ||
          `PFS API error (${res.status})`;
        throw new RegistryDriverError(errMsg, res.status, errCode);
      }

      return (json ?? {}) as T;
    } catch (err) {
      if (err instanceof RegistryDriverError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new RegistryDriverError('PFS API request timed out', 504, 'upstream_timeout');
      }
      throw new RegistryDriverError(
        err instanceof Error ? err.message : 'Failed to connect to PFS API',
        502,
        'upstream_unreachable'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async testConnection() {
    try {
      const { suffixes, diagnostics } = await this.discoverSuffixes();
      return { ok: true, suffixCount: suffixes.length, suffixes, diagnostics };
    } catch (err) {
      return {
        ok: false,
        suffixCount: 0,
        suffixes: [],
        error: err instanceof Error ? err.message : 'Connection failed'
      };
    }
  }

  /**
   * Lists ONLY authorized subregistry suffixes for the authenticated PFS account:
   * 1. Fast path: rows of the authenticated public catalog flagged `ownedByViewer: true`
   *    (supports both BYOS domains and MyBlogs multi-user official suffix grants).
   * 2. Fallback diff: full authenticated catalog minus the anonymous public catalog, plus
   *    active BYOS / officialGrant rows (`GET /api/domains/byos`) matched by fqdn.
   */
  async listSuffixes(): Promise<UpstreamSuffix[]> {
    const { suffixes } = await this.discoverSuffixes();
    return suffixes;
  }

  private async discoverSuffixes(): Promise<{
    suffixes: UpstreamSuffix[];
    diagnostics: ConnectionDiagnostics;
  }> {
    const [byosRes, catalogRes] = await Promise.all([
      this.request<{ domains?: ByosDomainRecord[] }>('GET', '/api/domains/byos').catch((err) => {
        if (
          err instanceof RegistryDriverError &&
          (err.statusCode === 401 || err.statusCode === 403)
        ) {
          throw err;
        }
        return { domains: [] as ByosDomainRecord[] };
      }),
      this.request<{ enabled?: boolean; suffixes?: UpstreamSuffix[] }>(
        'GET',
        '/api/domains/suffixes'
      )
    ]);

    const byosDomains = byosRes.domains ?? [];
    const activeByosMap = new Map<string, ByosDomainRecord>();
    const pendingByos: Array<{ fqdn: string; status: string }> = [];
    for (const item of byosDomains) {
      if (item.status === 'active' && item.fqdn) {
        activeByosMap.set(item.fqdn.trim().toLowerCase(), item);
      } else if (item.fqdn && (item.status === 'pending_ns' || item.status === 'pending_review')) {
        pendingByos.push({ fqdn: item.fqdn, status: item.status });
      }
    }

    const diagnostics: ConnectionDiagnostics = {
      domainsEnabled: catalogRes.enabled !== false,
      totalByosCount: byosDomains.length,
      activeByosCount: activeByosMap.size,
      pendingByos,
      disabledActiveByos: []
    };

    const catalog = catalogRes.suffixes ?? [];
    const catalogFqdns = new Set(catalog.map((s) => s.suffix.trim().toLowerCase()));
    for (const [fqdn] of activeByosMap) {
      if (!catalogFqdns.has(fqdn)) {
        diagnostics.disabledActiveByos.push(fqdn);
      }
    }

    // Fast path: viewer-scoped ownership flags directly on the catalog rows.
    const owned = catalog
      .filter((s) => s.ownedByViewer === true)
      .map((s) => {
        const byosMatch = activeByosMap.get(s.suffix.trim().toLowerCase());
        return {
          ...s,
          officialGrant: byosMatch?.officialGrant === true || s.source === 'official'
        };
      });
    if (owned.length > 0) {
      return { suffixes: owned, diagnostics };
    }

    // Fallback diff. NOTE: always diffs the FULL authenticated catalog — never a
    // server-side pre-filtered subset — so an empty/semantic-mismatched `owned`
    // filter upstream can no longer erase the user's own suffixes.
    let publicIds: Set<string> | null = null;
    try {
      const publicSuffixesRes = await this.request<{ suffixes?: UpstreamSuffix[] }>(
        'GET',
        '/api/domains/suffixes',
        undefined,
        { anonymous: true }
      );
      publicIds = new Set((publicSuffixesRes.suffixes ?? []).map((s) => s.id));
    } catch {
      // Anonymous catalog unavailable: degrade to BYOS-evidence-only matching
      // instead of misclassifying every catalog row as a private grant.
      publicIds = null;
    }

    const authorized: UpstreamSuffix[] = [];
    for (const suffix of catalog) {
      const key = suffix.suffix.trim().toLowerCase();
      const ownedByos = activeByosMap.get(key);
      const isPrivateGranted =
        suffix.visibility === 'private' || (publicIds !== null && !publicIds.has(suffix.id));

      if (ownedByos || isPrivateGranted) {
        authorized.push({
          ...suffix,
          source: ownedByos && !ownedByos.officialGrant ? 'byos' : suffix.source,
          visibility: ownedByos ? ownedByos.mode : isPrivateGranted ? 'private' : suffix.visibility,
          ownedByViewer: true,
          officialGrant: ownedByos?.officialGrant === true || suffix.source === 'official'
        });
      }
    }

    return { suffixes: authorized, diagnostics };
  }

  async checkAvailability(upstreamSuffixId: string, label: string): Promise<UpstreamAvailability> {
    const qs = new URLSearchParams({
      suffixId: upstreamSuffixId,
      label
    });
    return this.request<UpstreamAvailability>('GET', `/api/domains/check?${qs.toString()}`);
  }

  async registerDomain(payload: UpstreamRegisterPayload): Promise<{ domain: UpstreamDomain }> {
    const data = await this.request<{ domain: UpstreamDomain }>('POST', '/api/domains', {
      suffixId: payload.suffixId,
      label: payload.label,
      years: payload.years,
      ...(payload.nameservers?.length ? { nameservers: payload.nameservers } : {}),
      dnssecEnabled: false,
      agreePfsRegistration: true,
      agreePfsAup: true,
      agreeByosRegistration: payload.agreeByosRegistration ?? true,
      whois: payload.whois
    });
    return { domain: data.domain };
  }

  async getDomain(upstreamDomainId: string): Promise<UpstreamDomain> {
    const data = await this.request<{ domain: UpstreamDomain }>(
      'GET',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}`
    );
    return data.domain;
  }

  async updateNameservers(
    upstreamDomainId: string,
    nameservers: string[]
  ): Promise<UpstreamDomain> {
    const data = await this.request<{ domain: UpstreamDomain }>(
      'PATCH',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}`,
      { nameservers }
    );
    return data.domain;
  }

  async renewDomain(
    upstreamDomainId: string,
    months: number,
    requestId?: string
  ): Promise<{ domain: UpstreamDomain; newExpiresAt: string; months: number }> {
    return this.request<{ domain: UpstreamDomain; newExpiresAt: string; months: number }>(
      'POST',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}/renew`,
      {
        months,
        ...(requestId ? { requestId } : {})
      }
    );
  }

  async listContacts(): Promise<UpstreamContact[]> {
    const data = await this.request<{ contacts?: UpstreamContact[] }>(
      'GET',
      '/api/domains/contacts'
    );
    return Array.isArray(data.contacts) ? data.contacts : [];
  }

  async createContact(contact: WhoisContactFields, label?: string): Promise<UpstreamContact> {
    const data = await this.request<{ contact: UpstreamContact }>('POST', '/api/domains/contacts', {
      ...contact,
      ...(label ? { label } : {})
    });
    return data.contact;
  }

  async updateContact(
    upstreamContactId: string,
    contact: WhoisContactFields,
    label?: string
  ): Promise<{ contact: UpstreamContact; emailChanged: boolean }> {
    return this.request<{ contact: UpstreamContact; emailChanged: boolean }>(
      'PATCH',
      `/api/domains/contacts/${encodeURIComponent(upstreamContactId)}`,
      {
        ...contact,
        ...(label !== undefined ? { label } : {})
      }
    );
  }

  async bindDomainContact(
    upstreamDomainId: string,
    input: { contactId: string } | { contact: WhoisContactFields; label?: string }
  ): Promise<UpstreamDomain> {
    const data = await this.request<{ domain: UpstreamDomain }>(
      'PATCH',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}/whois`,
      input
    );
    return data.domain;
  }

  async suspendDomain(upstreamDomainId: string, reason?: string): Promise<UpstreamDomain> {
    const data = await this.request<{ domain: UpstreamDomain }>(
      'POST',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}/suspend`,
      reason ? { reason } : {}
    );
    return data.domain;
  }

  async activateDomain(upstreamDomainId: string): Promise<UpstreamDomain> {
    const data = await this.request<{ domain: UpstreamDomain }>(
      'POST',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}/activate`,
      {}
    );
    return data.domain;
  }

  async resendWhoisVerification(upstreamDomainId: string): Promise<{ ok: boolean }> {
    await this.request<Record<string, unknown>>(
      'POST',
      `/api/domains/${encodeURIComponent(upstreamDomainId)}/whois/resend-verification`,
      {}
    );
    return { ok: true };
  }

  async listWebhooks(): Promise<{
    webhooks: UpstreamWebhook[];
    availableEvents: string[];
  }> {
    const data = await this.request<{
      webhooks?: UpstreamWebhook[];
      availableEvents?: string[];
    }>('GET', '/api/me/webhooks');
    return {
      webhooks: Array.isArray(data.webhooks) ? data.webhooks : [],
      availableEvents: Array.isArray(data.availableEvents) ? data.availableEvents : []
    };
  }

  async createWebhook(
    url: string,
    events: string[]
  ): Promise<{ webhook: { id: string; secret: string }; message?: string }> {
    return this.request<{ webhook: { id: string; secret: string }; message?: string }>(
      'POST',
      '/api/me/webhooks',
      { url, events }
    );
  }

  async deleteWebhook(webhookId: string): Promise<{ ok: boolean }> {
    await this.request<Record<string, unknown>>(
      'DELETE',
      `/api/me/webhooks/${encodeURIComponent(webhookId)}`
    );
    return { ok: true };
  }

  async testWebhook(webhookId: string): Promise<{ deliveryId: string }> {
    const data = await this.request<{ deliveryId?: string }>(
      'POST',
      `/api/me/webhooks/${encodeURIComponent(webhookId)}/test`,
      {}
    );
    return { deliveryId: data.deliveryId ?? '' };
  }
}
