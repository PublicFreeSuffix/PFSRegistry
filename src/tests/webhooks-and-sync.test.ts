import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
import { MockRegistryDriver, setTestRegistryDriver } from '@/core/drivers/registry';
import { setTestMailDriver, type MailMessage } from '@/core/drivers/mail';
import {
  signPfsWebhookPayload,
  verifyPfsWebhookSignature
} from '@/core/webhooks/pfs-verify';
import { runInitialSetup } from '@/services/setup';
import { completeOAuthSignIn } from '@/core/auth/oauth';
import { countUserActiveDomains, registerUserDomain } from '@/services/domains';
import {
  processPfsWebhookEvent,
  reconcileAllDomainsFromUpstream,
  sendExpiryReminders
} from '@/services/webhook-sync';

function makeHeaders(map: Record<string, string>) {
  const lower = new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null;
    }
  };
}

describe('PFS Webhook HMAC verification', () => {
  const secret = 'whsec_test_secret_123456';
  const rawBody = JSON.stringify({
    deliveryId: 'del-1',
    event: 'domain:suspended',
    data: { domainId: 'd-1' }
  });

  it('accepts valid signature within 300s tolerance and rejects tampered/expired/wrong-secret', () => {
    const now = 1_700_000_000;
    const { signatureHeader, timestampHeader } = signPfsWebhookPayload(
      secret,
      rawBody,
      now
    );

    expect(
      verifyPfsWebhookSignature(
        secret,
        rawBody,
        makeHeaders({
          'x-comit-signature': signatureHeader,
          'x-comit-timestamp': timestampHeader
        }),
        now + 60
      )
    ).toBe(true);

    // Tampered body
    expect(
      verifyPfsWebhookSignature(
        secret,
        rawBody + ' ',
        makeHeaders({ 'x-comit-signature': signatureHeader }),
        now + 10
      )
    ).toBe(false);

    // Expired timestamp (> 300s)
    expect(
      verifyPfsWebhookSignature(
        secret,
        rawBody,
        makeHeaders({ 'x-comit-signature': signatureHeader }),
        now + 301
      )
    ).toBe(false);

    // Wrong secret
    expect(
      verifyPfsWebhookSignature(
        'whsec_wrong',
        rawBody,
        makeHeaders({ 'x-comit-signature': signatureHeader }),
        now + 10
      )
    ).toBe(false);
  });
});

describe('Inbound Webhook sync, pull reconciliation, and expiry reminders', () => {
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
        return { status: 'sent', messageId: `m-${sentMails.length}` };
      }
    });
  });

  afterEach(() => {
    setTestRegistryDriver(null);
    setTestMailDriver(null);
    resetDbForTests();
  });

  it('syncs suspended/activated/nsChanged/contactVerified/expired/released webhooks idempotently, reconciles drift, and sends deduped expiry reminders', async () => {
    await runInitialSetup({
      adminName: 'Admin',
      adminEmail: 'admin@test.org',
      adminPassword: 'StrongPassword123',
      brandName: 'TestReg',
      copyrightName: '© TestReg',
      pfsApiBaseUrl: 'mock://local',
      pfsApiToken: 'mbt_test_123456',
      initialUserQuota: 2,
      inviteEnabled: true,
      inviteOnlyMode: false,
      inviteRewardQuota: 1,
      telegramUrl: '',
      forumUrl: '',
      homepageUrl: '',
      suffixes: [
        {
          upstreamSuffixId: mockDriver.suffixes[0].id,
          suffix: mockDriver.suffixes[0].suffix,
          suffixUnicode: mockDriver.suffixes[0].suffixUnicode,
          source: 'byos',
          enabled: true,
          maxPerUser: null,
          minLabelLength: 1,
          maxLabelLength: 63,
          externalNsForbidden: false,
          dnssecAvailable: false
        }
      ]
    });

    const suffix = db.select().from(schema.suffixes).get()!;
    const { user } = await completeOAuthSignIn({
      profile: {
        provider: 'github',
        providerAccountId: 'gh-99',
        email: 'holder@test.org',
        name: 'Holder',
        avatarUrl: null,
        username: 'holder'
      }
    });

    const domain = await registerUserDomain({
      user,
      suffixId: suffix.id,
      label: 'syncme',
      years: 1,
      nameservers: ['a.ns.fs5.net', 'b.ns.fs5.net'],
      whois: {
        contact: {
          firstName: 'Jane',
          lastName: 'Doe',
          email: 'holder@test.org',
          country: 'US',
          province: 'CA',
          city: 'SF'
        }
      }
    });

    // 1. domain:suspended + duplicate deliveryId
    const s1 = await processPfsWebhookEvent({
      deliveryId: 'del-susp-1',
      event: 'domain:suspended',
      data: { domainId: domain.upstreamDomainId, fqdn: domain.fqdn }
    });
    expect(s1.status).toBe('processed');
    expect(
      db.select().from(schema.domains).where(eq(schema.domains.id, domain.id)).get()
        ?.status
    ).toBe('suspended');

    const dup = await processPfsWebhookEvent({
      deliveryId: 'del-susp-1',
      event: 'domain:suspended',
      data: { domainId: domain.upstreamDomainId, fqdn: domain.fqdn }
    });
    expect(dup.status).toBe('duplicate');

    // 2. domain:activated
    await processPfsWebhookEvent({
      deliveryId: 'del-act-1',
      event: 'domain:activated',
      data: { domainId: domain.upstreamDomainId }
    });
    expect(
      db.select().from(schema.domains).where(eq(schema.domains.id, domain.id)).get()
        ?.status
    ).toBe('active');

    // 3. domain:nsChanged
    await processPfsWebhookEvent({
      deliveryId: 'del-ns-1',
      event: 'domain:nsChanged',
      data: {
        domainId: domain.upstreamDomainId,
        nameservers: ['ns1.desec.io', 'ns2.desec.org']
      }
    });
    expect(
      db.select().from(schema.domains).where(eq(schema.domains.id, domain.id)).get()
        ?.nameserversJson
    ).toBe(JSON.stringify(['ns1.desec.io', 'ns2.desec.org']));

    // 4. domain:contactVerified
    await processPfsWebhookEvent({
      deliveryId: 'del-ver-1',
      event: 'domain:contactVerified',
      data: { contactId: domain.whois!.upstreamContactId }
    });
    expect(
      db
        .select()
        .from(schema.whoisContacts)
        .where(eq(schema.whoisContacts.id, domain.whois!.id))
        .get()?.verifiedAt
    ).not.toBeNull();

    // 5. Pull reconciliation catches upstream NS drift
    await mockDriver.updateNameservers(domain.upstreamDomainId, [
      'kiki.bunny.net',
      'coco.bunny.net'
    ]);
    const rec = await reconcileAllDomainsFromUpstream();
    expect(rec.updated).toBe(1);
    expect(
      db.select().from(schema.domains).where(eq(schema.domains.id, domain.id)).get()
        ?.nameserversJson
    ).toBe(JSON.stringify(['kiki.bunny.net', 'coco.bunny.net']));

    // 6. Expiry reminder (5 days left -> hits 7d threshold once, deduped on 2nd call)
    const now = new Date();
    const in5Days = new Date(now.getTime() + 5 * 86_400_000);
    db.update(schema.domains)
      .set({ expiresAt: in5Days })
      .where(eq(schema.domains.id, domain.id))
      .run();

    const rem1 = await sendExpiryReminders(now);
    expect(rem1.sent).toBe(1);
    const rem2 = await sendExpiryReminders(now);
    expect(rem2.sent).toBe(0);

    // 7. domain:released frees up user quota
    expect(countUserActiveDomains(user.id)).toBe(1);
    await processPfsWebhookEvent({
      deliveryId: 'del-rel-1',
      event: 'domain:released',
      data: { domainId: domain.upstreamDomainId }
    });
    expect(countUserActiveDomains(user.id)).toBe(0);
    expect(sentMails.some((m) => m.template === 'domain_released_webhook')).toBe(true);
  });
});
