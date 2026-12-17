import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetDbForTests } from '@/db';
import { setupTestD1Db } from './helpers/d1-test-db';
import {
  assertSafeDiscoveryUrl,
  createOAuthProvider,
  deleteOAuthProvider,
  isPrivateOrReservedIp,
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
    setupTestD1Db();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it('creates SEUS OAuth provider, builds standard PKCE S256 authorize URL, and masks secret', async () => {
    const preset = OAUTH_PROVIDER_PRESETS.seus;
    const created = await createOAuthProvider({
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
      enabled: true,
      signupBonusQuota: 3
    });

    expect(created.slug).toBe('seus');
    expect(created.hasClientSecret).toBe(true);
    expect(created.clientSecretMasked).not.toContain('seus_secret_xyz');
    expect(created.signupBonusQuota).toBe(3);

    const resolved = await resolveOAuthProviderBySlug('seus');
    expect(resolved).not.toBeNull();
    expect(resolved?.clientSecret).toBe('seus_secret_xyz');
    expect(resolved?.signupBonusQuota).toBe(3);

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

  it('supports custom OIDC providers CRUD and hides disabled providers from public list', async () => {
    const custom = await createOAuthProvider({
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

    expect(custom.signupBonusQuota).toBe(0); // default: no channel bonus

    expect((await listActiveOAuthProviders()).some((p) => p.slug === 'authentik')).toBe(true);

    await updateOAuthProvider(custom.id, { enabled: false });
    expect((await listActiveOAuthProviders()).some((p) => p.slug === 'authentik')).toBe(false);
    expect(await resolveOAuthProviderBySlug('authentik')).toBeNull();

    await deleteOAuthProvider(custom.id);
    expect(await listOAuthProvidersForAdmin()).toHaveLength(0);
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

  it('blocks SSRF targets in OIDC discovery (private IPs, loopback, link-local, HTTP, .internal)', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.12.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('100.64.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrReservedIp('2606:4700:4700::1111')).toBe(false);

    await expect(assertSafeDiscoveryUrl('http://s.eus')).rejects.toThrow(/https/i);
    await expect(assertSafeDiscoveryUrl('https://127.0.0.1')).rejects.toThrow(/private/i);
    await expect(assertSafeDiscoveryUrl('https://169.254.169.254')).rejects.toThrow(/private/i);
    await expect(assertSafeDiscoveryUrl('https://localhost')).rejects.toThrow(/not allowed/i);
    await expect(assertSafeDiscoveryUrl('https://metadata.google.internal')).rejects.toThrow(
      /not allowed/i
    );
    await expect(assertSafeDiscoveryUrl('https://user:pass@1.1.1.1')).rejects.toThrow(
      /credentials/i
    );
  });
});
