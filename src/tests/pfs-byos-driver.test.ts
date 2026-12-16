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

      if (url.endsWith('/api/domains/suffixes')) {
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
    expect(result.map((s) => s.suffix)).toEqual([
      'myshared.net',
      'myprivate.io',
      'vip.pfs.org'
    ]);
    expect(result.find((s) => s.suffix === 'vip.pfs.org')?.visibility).toBe('private');
    expect(result.find((s) => s.suffix === 'pfs.example')).toBeUndefined();
    expect(result.find((s) => s.suffix === 'stranger.org')).toBeUndefined();
  });

  it('fails fast with 401 when Bearer token is unauthorized instead of returning public suffixes', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/domains/byos')) {
        return new Response(
          JSON.stringify({ code: 'unauthorized', message: 'Invalid token' }),
          { status: 401 }
        );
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
});
