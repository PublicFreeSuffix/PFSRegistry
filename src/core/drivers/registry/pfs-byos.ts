import type { WhoisContactFields } from '@/core/validation/domain';
import {
  RegistryDriverError,
  type RegistryDriver,
  type UpstreamAvailability,
  type UpstreamContact,
  type UpstreamDomain,
  type UpstreamRegisterPayload,
  type UpstreamSuffix
} from './types';

export interface PfsByosConfig {
  baseUrl: string;
  apiToken: string;
  timeoutMs?: number;
}

/**
 * PFS BYOS Subregistry Driver — integrates with MyBlogs `/api/domains/*` REST API
 * using `Authorization: Bearer mbt_...`.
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
    body?: unknown
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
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
      const suffixes = await this.listSuffixes();
      // Also verify token is valid for authenticated endpoints via /api/domains/contacts
      await this.request<{ contacts?: unknown[] }>('GET', '/api/domains/contacts');
      return { ok: true, suffixCount: suffixes.length, suffixes };
    } catch (err) {
      return {
        ok: false,
        suffixCount: 0,
        suffixes: [],
        error: err instanceof Error ? err.message : 'Connection failed'
      };
    }
  }

  async listSuffixes(): Promise<UpstreamSuffix[]> {
    const data = await this.request<{ suffixes?: UpstreamSuffix[] }>(
      'GET',
      '/api/domains/suffixes'
    );
    return Array.isArray(data.suffixes) ? data.suffixes : [];
  }

  async checkAvailability(
    upstreamSuffixId: string,
    label: string
  ): Promise<UpstreamAvailability> {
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

  async createContact(
    contact: WhoisContactFields,
    label?: string
  ): Promise<UpstreamContact> {
    const data = await this.request<{ contact: UpstreamContact }>(
      'POST',
      '/api/domains/contacts',
      {
        ...contact,
        ...(label ? { label } : {})
      }
    );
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
}
