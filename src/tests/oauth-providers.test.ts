import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '@/db/schema';
import { resetDbForTests, runMigrations, setTestDb } from '@/db';
import {
  createOAuthProvider,
  deleteOAuthProvider,
  listActiveOAuthProviders,
  listOAuthProvidersForAdmin,
  OAUTH_PROVIDER_PRESETS,
  resolveOAuthProviderBySlug,
  updateOAuthProvider,
  validateLogoDataUrl
} from '@/services/oauth-providers';
import { buildOAuthAuthorizeUrl, generatePkcePair } from '@/core/auth/oauth';

describe('Dynamic OAuth Providers (SEUS + Custom OIDC + Logo validation)', () => {
  beforeEach(() => {
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    const db = drizzle(sqlite, { schema });
    runMigrations(db);
    setTestDb(sqlite, db);
  });

  afterEach(() => {
    resetDbForTests();
  });

  it('creates SEUS OAuth provider, builds standard PKCE S256 authorize URL, and masks secret', () => {
    const preset = OAUTH_PROVIDER_PRESETS.seus;
    const created = createOAuthProvider({
      slug: preset.slug,
      name: preset.name,
      kind: 'seus',
      issuerUrl: preset.issuerUrl,
      authorizationUrl: preset.authorizationUrl,
      tokenUrl: preset.tokenUrl,
      userInfoUrl: preset.userInfoUrl,
      scopes: preset.scopes,
      clientId: 'seus_client_123',
      clientSecret: 'seus_secret_xyz',
      usePkce: true,
      enabled: true
    });

    expect(created.slug).toBe('seus');
    expect(created.hasClientSecret).toBe(true);
    expect(created.clientSecretMasked).not.toContain('seus_secret_xyz');

    const resolved = resolveOAuthProviderBySlug('seus');
    expect(resolved).not.toBeNull();
    expect(resolved?.clientSecret).toBe('seus_secret_xyz');

    const pkce = generatePkcePair();
    const authUrl = new URL(
      buildOAuthAuthorizeUrl({
        provider: resolved!,
        redirectUri: 'https://registry.example/api/auth/callback/seus',
        state: 'state_abc',
        codeChallenge: pkce.codeChallenge
      })
    );

    expect(authUrl.origin + authUrl.pathname).toBe('https://s.eus/oauth/authorize');
    expect(authUrl.searchParams.get('client_id')).toBe('seus_client_123');
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('scope')).toBe('openid profile email');
    expect(authUrl.searchParams.get('code_challenge')).toBe(pkce.codeChallenge);
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('supports custom OIDC providers CRUD and hides disabled providers from public list', () => {
    const custom = createOAuthProvider({
      slug: 'authentik',
      name: 'Authentik',
      kind: 'oidc',
      issuerUrl: 'https://auth.example.org/application/o/pfs',
      authorizationUrl: 'https://auth.example.org/application/o/authorize/',
      tokenUrl: 'https://auth.example.org/application/o/token/',
      userInfoUrl: 'https://auth.example.org/application/o/userinfo/',
      clientId: 'ak_id',
      clientSecret: 'ak_secret',
      enabled: true
    });

    expect(listActiveOAuthProviders().some((p) => p.slug === 'authentik')).toBe(true);

    updateOAuthProvider(custom.id, { enabled: false });
    expect(listActiveOAuthProviders().some((p) => p.slug === 'authentik')).toBe(false);
    expect(resolveOAuthProviderBySlug('authentik')).toBeNull();

    deleteOAuthProvider(custom.id);
    expect(listOAuthProvidersForAdmin()).toHaveLength(0);
  });

  it('validates uploaded logo data URLs and blocks unsafe SVG scripts', () => {
    const safePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    expect(validateLogoDataUrl(safePng)).toBe(safePng);
    expect(validateLogoDataUrl('')).toBeNull();

    const unsafeSvg =
      'data:image/svg+xml;base64,' +
      Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64');
    expect(() => validateLogoDataUrl(unsafeSvg)).toThrow(/disallowed active content/i);

    expect(() => validateLogoDataUrl('https://evil.example/logo.png')).toThrow(/valid/i);
  });
});
