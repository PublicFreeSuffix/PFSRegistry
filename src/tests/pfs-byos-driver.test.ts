import { afterEach, describe, expect, it, vi } from 'vitest';
import { PfsByosDriver } from '@/core/drivers/registry/pfs-byos';

describe('PfsByosDriver authorized suffix filtering', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('returns ONLY owned active BYOS suffixes and exclusively granted private suffixes, excluding public community suffixes', async () => {
    const communityOfficial = {
      id: 'pub-official-1',
      suffix: 'pfs.example',
      suffixUnicode: 'pfs.example',
      minLabelLength: 1,
      maxLabelLength: 63,
      source: 'official',
      visibility: 'shared',
      dnssecAvailable: true,
      externalNsForbidden: false,
      enabled: true
    };
    const otherUserSharedByos = {
      id: 'pub-other-byos-2',
      suffix: 'stranger.org',
      suffixUnicode: 'stranger.org',
      minLabelLength: 1,
      maxLabelLength: 63,
      source: 'byos',
      visibility: 'shared',
      dnssecAvailable: false,
      externalNsForbidden: false,
      enabled: true
    };
    const myActiveSharedByos = {
      id: 'my-byos-shared-3',
      suffix: 'myshared.net',
      suffixUnicode: 'myshared.net',
      minLabelLength: 2,
      maxLabelLength: 63,
      source: 'byos',
      visibility: 'shared',
      dnssecAvailable: false,
      externalNsForbidden: false,
      enabled: true
    };
    const myActivePrivateByos = {
      id: 'my-byos-private-4',
      suffix: 'myprivate.io',
      suffixUnicode: 'myprivate.io',
      minLabelLength: 1,
      maxLabelLength: 63,
      source: 'byos',
      visibility: 'private',
      dnssecAvailable: false,
      externalNsForbidden: false,
      enabled: true
    };
    const myGrantedOfficialPrivate = {
      id: 'my-official-granted-5',
      suffix: 'vip.pfs.org',
      suffixUnicode: 'vip.pfs.org',
      minLabelLength: 1,
      maxLabelLength: 63,
      source: 'official',
      // MyBlogs publicSuffixDto currently reports 'shared' on official rows,
      // but omits them from anonymous GET /api/domains/suffixes
      visibility: 'shared',
      dnssecAvailable: true,
      externalNsForbidden: false,
      enabled: true
    };

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const hasAuth = Boolean(headers.Authorization);

      if (url.endsWith('/api/domains/byos')) {
        expect(hasAuth).toBe(true);
        return new Response(
          JSON.stringify({
            domains: [
              { id: 'b1', fqdn: 'myshared.net', status: 'active', mode: 'shared' },
              { id: 'b2', fqdn: 'myprivate.io', status: 'active', mode: 'private' },
              { id: 'b3', fqdn: 'pending.dev', status: 'pending_review', mode: 'private' }
            ]
          }),
          { status: 200 }
        );
      }

      if (url.includes('/api/domains/suffixes')) {
        if (hasAuth) {
          return new Response(
            JSON.stringify({
              suffixes: [
                communityOfficial,
                otherUserSharedByos,
                myActiveSharedByos,
                myActivePrivateByos,
                myGrantedOfficialPrivate
              ]
            }),
            { status: 200 }
          );
        }
        // Anonymous response: only public community suffixes
        return new Response(
          JSON.stringify({
            suffixes: [communityOfficial, otherUserSharedByos, myActiveSharedByos]
          }),
          { status: 200 }
        );
      }

      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({
      baseUrl: 'https://s.eus',
      apiToken: 'mbt_valid_token'
    });

    const result = await driver.listSuffixes();
    expect(result.map((s) => s.suffix)).toEqual(['myshared.net', 'myprivate.io', 'vip.pfs.org']);
    expect(result.find((s) => s.suffix === 'vip.pfs.org')?.visibility).toBe('private');
    expect(result.find((s) => s.suffix === 'pfs.example')).toBeUndefined();
    expect(result.find((s) => s.suffix === 'stranger.org')).toBeUndefined();
  });

  it('fails fast with 401 when Bearer token is unauthorized instead of returning public suffixes', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/domains/byos')) {
        return new Response(JSON.stringify({ code: 'unauthorized', message: 'Invalid token' }), {
          status: 401
        });
      }
      return new Response(JSON.stringify({ suffixes: [] }), { status: 200 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({
      baseUrl: 'https://s.eus',
      apiToken: 'mbt_invalid'
    });

    const conn = await driver.testConnection();
    expect(conn.ok).toBe(false);
    expect(conn.suffixCount).toBe(0);
    expect(conn.error).toContain('Invalid token');
  });

  it('uses ownedByViewer fast-path on the plain catalog without anonymous diff and wires suspend/activate/resend', async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? 'GET'} ${url}`);

      if (url.endsWith('/api/domains/byos')) {
        return new Response(JSON.stringify({ domains: [] }), { status: 200 });
      }
      if (url.includes('/api/domains/suffixes')) {
        return new Response(
          JSON.stringify({
            suffixes: [
              {
                id: 's-1',
                suffix: 'vip.pfs.org',
                suffixUnicode: 'vip.pfs.org',
                minLabelLength: 1,
                maxLabelLength: 63,
                source: 'official',
                visibility: 'private',
                dnssecAvailable: true,
                externalNsForbidden: false,
                enabled: true,
                ownedByViewer: true
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/domains/d-1/suspend')) {
        return new Response(JSON.stringify({ domain: { id: 'd-1', status: 'suspended' } }), {
          status: 200
        });
      }
      if (url.endsWith('/api/domains/d-1/activate')) {
        return new Response(JSON.stringify({ domain: { id: 'd-1', status: 'active' } }), {
          status: 200
        });
      }
      if (url.endsWith('/api/domains/d-1/whois/resend-verification')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({ baseUrl: 'https://s.eus', apiToken: 'mbt_ok' });
    const suffixes = await driver.listSuffixes();
    expect(suffixes).toHaveLength(1);
    expect(suffixes[0].suffix).toBe('vip.pfs.org');
    // Fast-path: byos + catalog only, NO 3rd anonymous call
    expect(calls).toHaveLength(2);

    const suspended = await driver.suspendDomain('d-1', 'Ban cascade');
    expect(suspended.status).toBe('suspended');
    const activated = await driver.activateDomain('d-1');
    expect(activated.status).toBe('active');
    const resent = await driver.resendWhoisVerification('d-1');
    expect(resent.ok).toBe(true);
  });

  it('falls back to byos evidence when ownedByViewer flags exist but are all false (empty fast-path must not win)', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const hasAuth = Boolean(headers.Authorization);

      if (url.endsWith('/api/domains/byos')) {
        return new Response(
          JSON.stringify({
            domains: [{ id: 'b1', fqdn: 'mydomain.net', status: 'active', mode: 'shared' }]
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/domains/suffixes')) {
        const rows = [
          {
            id: 'pub-1',
            suffix: 'fs.kg',
            suffixUnicode: 'fs.kg',
            minLabelLength: 4,
            maxLabelLength: 63,
            source: 'official',
            visibility: 'shared',
            dnssecAvailable: false,
            externalNsForbidden: false,
            enabled: true,
            ownedByViewer: false
          },
          {
            id: 'mine-1',
            suffix: 'mydomain.net',
            suffixUnicode: 'mydomain.net',
            minLabelLength: 1,
            maxLabelLength: 63,
            source: 'byos',
            visibility: 'shared',
            dnssecAvailable: false,
            externalNsForbidden: false,
            enabled: true,
            // Upstream flag mismatch: ownership recorded on the BYOS row, not the suffix DTO
            ownedByViewer: false
          }
        ];
        return new Response(JSON.stringify({ suffixes: rows }), { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({ baseUrl: 'https://s.eus', apiToken: 'mbt_ok' });
    const suffixes = await driver.listSuffixes();
    expect(suffixes.map((s) => s.suffix)).toEqual(['mydomain.net']);
    expect(suffixes[0].source).toBe('byos');
    expect(suffixes[0].visibility).toBe('shared');
    expect(suffixes.find((s) => s.suffix === 'fs.kg')).toBeUndefined();
  });

  it('tolerates a missing /api/domains/byos endpoint (404) and still returns flagged owned suffixes', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/domains/byos')) {
        return new Response('Not Found', { status: 404 });
      }
      if (url.includes('/api/domains/suffixes')) {
        return new Response(
          JSON.stringify({
            suffixes: [
              {
                id: 'mine-2',
                suffix: 'myprivate.io',
                suffixUnicode: 'myprivate.io',
                minLabelLength: 1,
                maxLabelLength: 63,
                source: 'byos',
                visibility: 'private',
                dnssecAvailable: false,
                externalNsForbidden: false,
                enabled: true,
                ownedByViewer: true
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({ baseUrl: 'https://s.eus', apiToken: 'mbt_ok' });
    const suffixes = await driver.listSuffixes();
    expect(suffixes.map((s) => s.suffix)).toEqual(['myprivate.io']);
  });

  it('degrades to byos-only matching when the anonymous catalog is unreachable instead of importing everything', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const hasAuth = Boolean(headers.Authorization);

      if (url.endsWith('/api/domains/byos')) {
        return new Response(
          JSON.stringify({
            domains: [{ id: 'b1', fqdn: 'mydomain.net', status: 'active', mode: 'shared' }]
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/domains/suffixes')) {
        if (!hasAuth) {
          // Anonymous catalog temporarily down
          return new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 });
        }
        return new Response(
          JSON.stringify({
            suffixes: [
              {
                id: 'mine-1',
                suffix: 'mydomain.net',
                suffixUnicode: 'mydomain.net',
                minLabelLength: 1,
                maxLabelLength: 63,
                source: 'byos',
                visibility: 'shared',
                dnssecAvailable: false,
                externalNsForbidden: false,
                enabled: true
              },
              {
                id: 'stranger-1',
                suffix: 'stranger.org',
                suffixUnicode: 'stranger.org',
                minLabelLength: 1,
                maxLabelLength: 63,
                source: 'byos',
                visibility: 'shared',
                dnssecAvailable: false,
                externalNsForbidden: false,
                enabled: true
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const driver = new PfsByosDriver({ baseUrl: 'https://s.eus', apiToken: 'mbt_ok' });
    const suffixes = await driver.listSuffixes();
    // Only the byos-proven suffix survives; stranger.org is NOT misimported as a "private grant"
    expect(suffixes.map((s) => s.suffix)).toEqual(['mydomain.net']);
  });
});
