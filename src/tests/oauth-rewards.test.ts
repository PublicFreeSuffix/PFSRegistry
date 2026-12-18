import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { resetDbForTests, type AppDb } from '@/db';
import { setupTestD1Db } from './helpers/d1-test-db';
import { bindOAuthAccountToUser, OAuthProfile } from '@/core/auth/oauth';
import {
  hasUserEverEarnedOAuthBonus,
  isOAuthIdentityAlreadyIntegrated,
  unbindOAuthAccountForUser
} from '@/services/oauth-rewards';
import { createOAuthProvider, updateOAuthProvider } from '@/services/oauth-providers';
import crypto from 'node:crypto';

describe('OAuth one-time reward ledger (anti-farming)', () => {
  let db: AppDb;
  let userSeq = 0;

  beforeEach(() => {
    db = setupTestD1Db().db;
    userSeq = 0;
  });

  afterEach(() => {
    resetDbForTests();
  });

  async function seedUser(domainQuota = 2, extra: Partial<schema.User> = {}) {
    userSeq += 1;
    const id = crypto.randomUUID();
    await db
      .insert(schema.users)
      .values({
        id,
        email: `user${userSeq}@ledger.test`,
        name: `User ${userSeq}`,
        role: 'user',
        domainQuota,
        inviteCode: `LEDGER${String(userSeq).padStart(4, '0')}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...extra
      })
      .run();
    return (await db.select().from(schema.users).where(eq(schema.users.id, id)).get())!;
  }

  function profile(provider: string, accountId: string, email: string): OAuthProfile {
    return {
      provider,
      providerAccountId: accountId,
      email,
      name: 'Ext User',
      avatarUrl: null,
      username: `ext_${accountId}`
    };
  }

  async function quotaOf(userId: string): Promise<number> {
    const u = (await db.select().from(schema.users).where(eq(schema.users.id, userId)).get())!;
    return u.domainQuota;
  }

  async function seedProviders() {
    await createOAuthProvider({
      slug: 'seus',
      name: 'SEUS',
      kind: 'seus',
      issuerUrl: 'https://seus.example',
      authorizationUrl: 'https://seus.example/authorize',
      tokenUrl: 'https://seus.example/token',
      userInfoUrl: 'https://seus.example/userinfo',
      scopes: 'openid profile email',
      clientId: 'seus_client',
      clientSecret: 'seus_secret',
      usePkce: true,
      enabled: true,
      signupBonusQuota: 3
    });
    await createOAuthProvider({
      slug: 'oidc-b',
      name: 'OIDC B',
      kind: 'oidc',
      issuerUrl: 'https://b.example',
      authorizationUrl: 'https://b.example/authorize',
      tokenUrl: 'https://b.example/token',
      userInfoUrl: 'https://b.example/userinfo',
      scopes: 'openid profile email',
      clientId: 'b_client',
      clientSecret: 'b_secret',
      usePkce: true,
      enabled: true,
      signupBonusQuota: 2
    });
    await createOAuthProvider({
      slug: 'free0',
      name: 'Free Zero',
      kind: 'oidc',
      issuerUrl: 'https://zero.example',
      authorizationUrl: 'https://zero.example/authorize',
      tokenUrl: 'https://zero.example/token',
      userInfoUrl: 'https://zero.example/userinfo',
      scopes: 'openid profile email',
      clientId: 'zero_client',
      clientSecret: 'zero_secret',
      usePkce: true,
      enabled: true,
      signupBonusQuota: 0
    });
  }

  it('grants the signup bonus once and records the ledger entry', async () => {
    await seedProviders();
    const u1 = await seedUser(2);

    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });

    expect(await quotaOf(u1.id)).toBe(5); // 2 initial + 3 one-time bonus
    expect(await hasUserEverEarnedOAuthBonus(u1.id)).toBe(true);
    expect(await isOAuthIdentityAlreadyIntegrated('seus', 'ext-1')).toBe(true);

    const ledger = await db.select().from(schema.oauthRewardLedger).all();
    expect(ledger).toHaveLength(1);
    expect(ledger[0].quotaAwarded).toBe(3);
    expect(ledger[0].reason).toBe('bind');
  });

  it('never re-grants after unbind + rebind of the same identity', async () => {
    await seedProviders();
    // passwordHash acts as a login fallback so the binding can be unbound
    const u1 = await seedUser(2, { passwordHash: 'x'.repeat(60) });

    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });
    expect(await quotaOf(u1.id)).toBe(5);

    // Unbind (user has one binding but this is a synthetic account — use admin-style user)
    const bindings = await db.select().from(schema.oauthAccounts).all();
    const unbind = await unbindOAuthAccountForUser({ userId: u1.id, bindingId: bindings[0].id });
    expect(unbind).toEqual({ ok: true, provider: 'seus' });
    expect(await quotaOf(u1.id)).toBe(5); // quota is not revoked

    // Re-bind the exact same identity → no second bonus
    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });
    expect(await quotaOf(u1.id)).toBe(5);
  });

  it('does not grant when the user binds other accounts after having earned a bonus', async () => {
    await seedProviders();
    const u1 = await seedUser(2);

    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });
    expect(await quotaOf(u1.id)).toBe(5);

    // Different provider, different identity → still no reward (user-level one-time)
    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('oidc-b', 'ext-2', 'ext2@idp.test')
    });
    expect(await quotaOf(u1.id)).toBe(5);

    const ledger = await db.select().from(schema.oauthRewardLedger).all();
    expect(ledger).toHaveLength(2);
    expect(ledger.find((r) => r.provider === 'oidc-b')?.quotaAwarded).toBe(0);
  });

  it('never grants an identity bonus to a second local user', async () => {
    await seedProviders();
    const u1 = await seedUser(2, { passwordHash: 'x'.repeat(60) });
    const u2 = await seedUser(2);

    await bindOAuthAccountToUser({
      userId: u1.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });
    expect(await quotaOf(u1.id)).toBe(5);

    // Unbind from u1 and bind the SAME external identity to u2 → no reward
    const bindings = await db
      .select()
      .from(schema.oauthAccounts)
      .where(eq(schema.oauthAccounts.userId, u1.id))
      .all();
    await unbindOAuthAccountForUser({ userId: u1.id, bindingId: bindings[0].id });

    await bindOAuthAccountToUser({
      userId: u2.id,
      profile: profile('seus', 'ext-1', 'ext1@idp.test')
    });
    expect(await quotaOf(u2.id)).toBe(2);
  });

  it('consumes a zero-bonus identity so later bonus increases cannot be farmed', async () => {
    await seedProviders();
    const u3 = await seedUser(2);

    await bindOAuthAccountToUser({
      userId: u3.id,
      profile: profile('free0', 'ext-9', 'ext9@idp.test')
    });
    expect(await quotaOf(u3.id)).toBe(2); // provider had no bonus
    expect(await hasUserEverEarnedOAuthBonus(u3.id)).toBe(false);

    // Admin raises the bonus to 5 afterwards
    const providers = await db.select().from(schema.oauthProviders).all();
    const free0 = providers.find((p) => p.slug === 'free0')!;
    await updateOAuthProvider(free0.id, { signupBonusQuota: 5 });

    // Unbind and rebind → identity already consumed by the zero-award ledger row
    const bindings = await db
      .select()
      .from(schema.oauthAccounts)
      .where(eq(schema.oauthAccounts.userId, u3.id))
      .all();
    await unbindOAuthAccountForUser({ userId: u3.id, bindingId: bindings[0].id });

    await bindOAuthAccountToUser({
      userId: u3.id,
      profile: profile('free0', 'ext-9', 'ext9@idp.test')
    });
    expect(await quotaOf(u3.id)).toBe(2);
  });

  it('protects the last remaining login method from being unbound', async () => {
    await seedProviders();
    const u4 = await seedUser(2); // no password fallback

    await bindOAuthAccountToUser({
      userId: u4.id,
      profile: profile('free0', 'ext-solo', 'solo@idp.test')
    });
    const binding = (
      await db
        .select()
        .from(schema.oauthAccounts)
        .where(eq(schema.oauthAccounts.userId, u4.id))
        .all()
    )[0];

    const denied = await unbindOAuthAccountForUser({ userId: u4.id, bindingId: binding.id });
    expect(denied).toEqual({ ok: false, code: 'last_login_method' });

    // With a password fallback the same unbind succeeds
    const u5 = await seedUser(2, { passwordHash: 'x'.repeat(60) });
    await bindOAuthAccountToUser({
      userId: u5.id,
      profile: profile('free0', 'ext-solo2', 'solo2@idp.test')
    });
    const binding5 = (
      await db
        .select()
        .from(schema.oauthAccounts)
        .where(eq(schema.oauthAccounts.userId, u5.id))
        .all()
    )[0];
    const allowed = await unbindOAuthAccountForUser({ userId: u5.id, bindingId: binding5.id });
    expect(allowed).toEqual({ ok: true, provider: 'free0' });
  });
});
