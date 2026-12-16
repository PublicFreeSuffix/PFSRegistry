import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
import { MockRegistryDriver, setTestRegistryDriver } from '@/core/drivers/registry';
import { setTestMailDriver, type MailMessage } from '@/core/drivers/mail';
import { runInitialSetup } from '@/services/setup';
import { completeOAuthSignIn } from '@/core/auth/oauth';
import { createApiToken } from '@/services/api-tokens';
import { grantSuffixToUser } from '@/services/suffixes';

// Route handlers under test
import { GET as getSuffixes } from '@/app/api/domains/suffixes/route';
import { GET as getByos } from '@/app/api/domains/byos/route';
import { GET as listDomains, POST as registerDomain } from '@/app/api/domains/route';
import { PATCH as patchDomainNs } from '@/app/api/domains/[id]/route';
import { POST as renewDomain } from '@/app/api/domains/[id]/renew/route';
import { GET as getTokensRoute, POST as createTokenRoute } from '@/app/api/tokens/route';
import { DELETE as deleteTokenRoute } from '@/app/api/tokens/[id]/route';
import { GET as getAdminSuffixes } from '@/app/api/admin/suffixes/route';

function api(path: string, token?: string, init?: RequestInit): Request {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return new Request(`http://localhost:3000${path}`, { ...init, headers });
}

describe('MyBlogs-compatible external API with personal Bearer tokens', () => {
  let mockDriver: MockRegistryDriver;
  let sentMails: MailMessage[];
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(() => {
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    db = drizzle(sqlite, { schema });
    setTestDb(sqlite, db);
    runMigrations(db);

    mockDriver = new MockRegistryDriver();
    setTestRegistryDriver(mockDriver);

    sentMails = [];
    setTestMailDriver({
      name: 'test-capture',
      async send(msg) {
        sentMails.push(msg);
        return { status: 'sent', messageId: `test-${sentMails.length}` };
      }
    });
  });

  afterEach(() => {
    setTestRegistryDriver(null);
    setTestMailDriver(null);
    resetDbForTests();
  });

  async function seed() {
    await runInitialSetup({
      adminName: 'Root Admin',
      adminEmail: 'admin@registry.test',
      adminPassword: 'SuperStrongPassword123',
      brandName: 'OpenPFS',
      copyrightName: '© OpenPFS',
      pfsApiBaseUrl: 'mock://local',
      pfsApiToken: 'mbt_mock_token_123456',
      initialUserQuota: 2,
      inviteEnabled: true,
      inviteOnlyMode: false,
      inviteRewardQuota: 1,
      telegramUrl: 'https://t.me/openpfs',
      forumUrl: 'https://forum.openpfs.test',
      homepageUrl: 'https://openpfs.test',
      suffixes: [
        {
          upstreamSuffixId: mockDriver.suffixes[0].id,
          suffix: mockDriver.suffixes[0].suffix,
          suffixUnicode: mockDriver.suffixes[0].suffixUnicode,
          source: 'byos',
          enabled: true,
          maxPerUser: 2,
          minLabelLength: 1,
          maxLabelLength: 63,
          externalNsForbidden: false,
          dnssecAvailable: false
        }
      ]
    });
    const suffix = db.select().from(schema.suffixes).get()!;
    const { user: alice } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-5001',
        email: 'api-user@example.com',
        name: 'API User',
        avatarUrl: null,
        username: 'apiuser'
      }
    });
    // Raise the global quota to isolate per-suffix behaviour
    db.update(schema.users).set({ domainQuota: 10 }).where(eq(schema.users.id, alice.id)).run();
    const { token } = createApiToken({ userId: alice.id, name: 'downstream-panel' });
    const suffixRow = db
      .select()
      .from(schema.suffixes)
      .where(eq(schema.suffixes.id, suffix.id))
      .get()!;
    return { suffix: suffixRow, alice, token };
  }

  it('issues tokens via the API and returns MyBlogs-shaped catalogs with ownedByViewer', async () => {
    const { suffix, alice, token } = await seed();

    // Token self-service via API (Bearer on /api/tokens)
    const created = await createTokenRoute(
      api('/api/tokens', token, {
        method: 'POST',
        body: JSON.stringify({ name: 'second' })
      })
    );
    expect(created.status).toBe(201);
    const listed = await getTokensRoute(api('/api/tokens', token));
    const body = (await listed.json()) as { tokens: Array<{ name: string }> };
    expect(body.tokens.map((t) => t.name)).toEqual(
      expect.arrayContaining(['downstream-panel', 'second'])
    );

    // Anonymous catalog: public, ownedByViewer false
    const anon = await getSuffixes(api('/api/domains/suffixes'));
    const anonBody = (await anon.json()) as { suffixes: Array<{ ownedByViewer: boolean }> };
    expect(anonBody.suffixes).toHaveLength(1);
    expect(anonBody.suffixes[0].ownedByViewer).toBe(false);

    // Without a grant the token user does NOT get owner treatment
    const preGrant = await getSuffixes(api('/api/domains/suffixes', token));
    const preBody = (await preGrant.json()) as { suffixes: Array<{ ownedByViewer: boolean }> };
    expect(preBody.suffixes[0].ownedByViewer).toBe(false);

    // Admin grants the platform suffix -> own-suffix treatment over API
    const admin = db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'admin@registry.test'))
      .get()!;
    grantSuffixToUser({ suffixId: suffix.id, userId: alice.id, grantedByUserId: admin.id });

    const owned = await getSuffixes(api('/api/domains/suffixes', token));
    const ownedBody = (await owned.json()) as {
      suffixes: Array<{ id: string; ownedByViewer: boolean; visibility: string }>;
    };
    expect(ownedBody.suffixes[0].ownedByViewer).toBe(true);
    expect(ownedBody.suffixes[0].id).toBe(suffix.id);

    // ?owned=1 filter
    const ownedOnly = await getSuffixes(api('/api/domains/suffixes?owned=1', token));
    const ownedOnlyBody = (await ownedOnly.json()) as { suffixes: unknown[] };
    expect(ownedOnlyBody.suffixes).toHaveLength(1);
  });

  it('shows granted suffixes in /api/domains/byos and gives full registration parity over the API', async () => {
    const { suffix, alice, token } = await seed();
    const admin = db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'admin@registry.test'))
      .get()!;
    grantSuffixToUser({ suffixId: suffix.id, userId: alice.id, grantedByUserId: admin.id });

    // Anonymous byos -> 401 (matches upstream contract)
    const anon = await getByos(api('/api/domains/byos'));
    expect(anon.status).toBe(401);

    // Granted suffix visible as an own-BYOS row, explicitly non-manageable
    const byos = await getByos(api('/api/domains/byos', token));
    const byosBody = (await byos.json()) as {
      domains: Array<{
        fqdn: string;
        status: string;
        mode: string;
        grantedByPlatform: boolean;
        managedByViewer: boolean;
      }>;
    };
    expect(byosBody.domains).toHaveLength(1);
    expect(byosBody.domains[0]).toMatchObject({
      fqdn: suffix.suffix,
      status: 'active',
      grantedByPlatform: true,
      managedByViewer: false
    });

    // Register with a downstream-panel-style payload (contact created inline)
    const registerRes = await registerDomain(
      api('/api/domains', token, {
        method: 'POST',
        body: JSON.stringify({
          suffixId: suffix.id,
          label: 'myblog',
          years: 1,
          nameservers: ['ns1.desec.io', 'ns2.desec.org'],
          agreePfsRegistration: true,
          agreePfsAup: true,
          agreeByosRegistration: true,
          whois: {
            contact: {
              firstName: 'A',
              lastName: 'PI',
              email: 'api-user@example.com',
              country: 'US',
              province: 'California',
              city: 'San Jose'
            }
          }
        })
      })
    );
    expect(registerRes.status).toBe(201);
    const regBody = (await registerRes.json()) as {
      domain: { id: string; fqdn: string; nameservers: string[]; whois: { id: string } | null };
    };
    expect(regBody.domain.fqdn).toBe('myblog.free.example.org');

    // Owner treatment over the API: bypasses the suffix maxPerUser=2 cap
    const contactId = regBody.domain.whois?.id;
    expect(contactId).toBeTruthy();
    const second = await registerDomain(
      api('/api/domains', token, {
        method: 'POST',
        body: JSON.stringify({
          suffixId: suffix.id,
          label: 'secondsite',
          years: 1,
          nameservers: ['ns1.desec.io', 'ns2.desec.org'],
          whois: { contactId }
        })
      })
    );
    expect(second.status).toBe(201);

    const domainsList = await listDomains(api('/api/domains', token));
    const listBody = (await domainsList.json()) as { domains: Array<{ id: string; fqdn: string }> };
    expect(listBody.domains.map((d) => d.fqdn)).toEqual(
      expect.arrayContaining(['myblog.free.example.org', 'secondsite.free.example.org'])
    );

    // PATCH /api/domains/[id] { nameservers } — MyBlogs NS update
    const patchRes = await patchDomainNs(
      api(`/api/domains/${regBody.domain.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ nameservers: ['kiki.bunny.net', 'coco.bunny.net'] })
      }),
      { params: Promise.resolve({ id: regBody.domain.id }) }
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as { domain: { nameservers: string[] } };
    expect(patchBody.domain.nameservers).toEqual(['kiki.bunny.net', 'coco.bunny.net']);

    // Renew over the API: MyBlogs envelope carries top-level newExpiresAt + months
    const renewRes = await renewDomain(
      api(`/api/domains/${regBody.domain.id}/renew`, token, {
        method: 'POST',
        body: JSON.stringify({ months: 12, requestId: 'req-1' })
      }),
      { params: Promise.resolve({ id: regBody.domain.id }) }
    );
    expect([200, 409]).toContain(renewRes.status);
    if (renewRes.status === 200) {
      const renewBody = (await renewRes.json()) as {
        domain: { id: string };
        newExpiresAt: string;
        months: number;
        requestId?: string;
      };
      expect(renewBody.domain.id).toBe(regBody.domain.id);
      expect(renewBody.months).toBe(12);
      expect(renewBody.requestId).toBe('req-1');
      expect(new Date(renewBody.newExpiresAt).getTime()).toBeGreaterThan(Date.now());
    }
  });

  it('keeps suffix management session-admin-only and revocation effective', async () => {
    const { alice, token } = await seed();

    // API tokens can never touch admin/management routes (admin routes are
    // session-cookie only — no Bearer support by design)
    const adminRes = await getAdminSuffixes();
    expect(adminRes.status).toBe(401);

    // Revoke -> the token stops authenticating everywhere
    const tokens = (await (await getTokensRoute(api('/api/tokens', token))).json()) as {
      tokens: Array<{ id: string }>;
    };
    const tokenId = tokens.tokens[0].id;
    const del = await deleteTokenRoute(api(`/api/tokens/${tokenId}`, token, { method: 'DELETE' }), {
      params: Promise.resolve({ id: tokenId })
    });
    expect(del.status).toBe(200);

    const after = await getSuffixes(api('/api/domains/suffixes?owned=1', token));
    const afterBody = (await after.json()) as { suffixes: unknown[] };
    // Token revoked: bearer no longer authenticates, anonymous view has no owned rows
    expect(afterBody.suffixes).toHaveLength(0);
  });
});
