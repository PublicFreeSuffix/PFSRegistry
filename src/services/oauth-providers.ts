import crypto from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { getDb, getRuntimeEnv } from '@/db';
import { oauthProviders } from '@/db/schema';
import { decryptSecret, encryptSecret, maskSecret } from '@/core/crypto/secrets';
import { getSetting } from '@/services/settings';

export type OAuthProviderKind = 'seus' | 'github' | 'google' | 'oidc';

export interface PublicOAuthProviderItem {
  slug: string;
  name: string;
  kind: OAuthProviderKind;
  logoDataUrl: string | null;
}

export interface ResolvedOAuthProvider {
  id: string;
  slug: string;
  name: string;
  kind: OAuthProviderKind;
  issuerUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string;
  clientId: string;
  clientSecret: string;
  logoDataUrl: string | null;
  usePkce: boolean;
  enabled: boolean;
  /** Extra domain quota granted to users who register via this provider (0 = no bonus) */
  signupBonusQuota: number;
}

export interface AdminOAuthProviderView {
  id: string;
  slug: string;
  name: string;
  kind: OAuthProviderKind;
  issuerUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string;
  clientId: string;
  clientSecretMasked: string;
  hasClientSecret: boolean;
  logoDataUrl: string | null;
  usePkce: boolean;
  enabled: boolean;
  signupBonusQuota: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const OAUTH_PROVIDER_PRESETS: Record<
  OAuthProviderKind,
  {
    slug: string;
    name: string;
    issuerUrl: string;
    authorizationUrl: string;
    tokenUrl: string;
    userInfoUrl: string;
    scopes: string;
    usePkce: boolean;
  }
> = {
  seus: {
    slug: 'seus',
    name: 'SEUS',
    issuerUrl: 'https://s.eus',
    authorizationUrl: 'https://s.eus/oauth/authorize',
    tokenUrl: 'https://s.eus/api/oauth/token',
    userInfoUrl: 'https://s.eus/api/oauth/userinfo',
    scopes: 'openid profile email',
    usePkce: true
  },
  github: {
    slug: 'github',
    name: 'GitHub',
    issuerUrl: 'https://github.com',
    authorizationUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scopes: 'read:user user:email',
    usePkce: false
  },
  google: {
    slug: 'google',
    name: 'Google',
    issuerUrl: 'https://accounts.google.com',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scopes: 'openid email profile',
    usePkce: true
  },
  oidc: {
    slug: '',
    name: '',
    issuerUrl: '',
    authorizationUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    scopes: 'openid profile email',
    usePkce: true
  }
};

export function normalizeProviderSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

const DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/=]+)$/;
const MAX_LOGO_DATA_URL_LEN = 200_000;

export function validateLogoDataUrl(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.length > MAX_LOGO_DATA_URL_LEN) {
    throw new Error('Logo image is too large (max ~150KB).');
  }
  const match = DATA_URL_RE.exec(trimmed);
  if (!match) {
    throw new Error('Logo must be a valid PNG, JPEG, WebP, GIF, or SVG image.');
  }
  const mimeSubtype = match[1];
  const base64Body = match[2];
  if (mimeSubtype === 'svg+xml') {
    const decoded = Buffer.from(base64Body, 'base64').toString('utf8');
    if (
      /<script[\s>]/i.test(decoded) ||
      /javascript:/i.test(decoded) ||
      /<foreignObject[\s>]/i.test(decoded) ||
      /\son[a-z]+\s*=/i.test(decoded)
    ) {
      throw new Error('SVG logo contains disallowed active content.');
    }
  }
  return trimmed;
}

export interface OidcDiscoveryResult {
  issuer: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string;
  usePkce: boolean;
}

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isValidIPv4(ip: string): boolean {
  const m = IPV4_RE.exec(ip);
  if (!m) return false;
  return m.slice(1).every((oct) => {
    const n = Number(oct);
    return n >= 0 && n <= 255;
  });
}

function isValidIPv6(ip: string): boolean {
  return ip.includes(':') && /^[0-9a-f:.]+$/i.test(ip);
}

/**
 * Pure-JS IPv4 / IPv6 private & reserved range check (Cloudflare Workers compatible).
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/^::ffff:/, '');

  if (isValidIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (isValidIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA
    if (
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true; // link-local fe80::/10
    }
    if (ip.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

async function resolveHostViaDoh(hostname: string): Promise<string[]> {
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      const res = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${type}`,
        { headers: { Accept: 'application/dns-json' } }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
      for (const ans of data.Answer ?? []) {
        if ((ans.type === 1 || ans.type === 28) && ans.data) {
          ips.push(ans.data);
        }
      }
    } catch {
      // ignore individual RR lookup error
    }
  }
  return ips;
}

export async function assertSafeDiscoveryUrl(inputUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(inputUrl);
  } catch {
    throw new Error('Please enter a valid Provider URL (e.g. https://s.eus).');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Provider URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Provider URL must not contain embedded credentials.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Provider URL host is not allowed.');
  }
  if (isValidIPv4(host) || isValidIPv6(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Provider URL must not point to a private or reserved IP address.');
    }
    return parsed;
  }
  const addresses = await resolveHostViaDoh(host);
  if (addresses.length === 0) {
    throw new Error(`Could not resolve Provider host "${host}".`);
  }
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr)) {
      throw new Error('Provider URL resolves to a private or reserved IP address.');
    }
  }
  return parsed;
}

export async function discoverOidcEndpoints(inputUrl: string): Promise<OidcDiscoveryResult> {
  const cleaned = inputUrl.trim().replace(/\/+$/, '');
  const parsed = await assertSafeDiscoveryUrl(cleaned);

  let currentUrl = parsed.pathname.endsWith('/.well-known/openid-configuration')
    ? cleaned
    : `${cleaned}/.well-known/openid-configuration`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= 2; hop++) {
      res = await fetch(currentUrl, {
        headers: { Accept: 'application/json' },
        redirect: 'manual',
        signal: controller.signal
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === 2) {
          throw new Error(
            `Discovery endpoint returned redirect HTTP ${res.status} (${currentUrl})`
          );
        }
        const nextUrl = new URL(location, currentUrl).toString();
        await assertSafeDiscoveryUrl(nextUrl);
        currentUrl = nextUrl;
        continue;
      }
      break;
    }
    if (!res || !res.ok) {
      throw new Error(`Discovery endpoint returned HTTP ${res?.status ?? 0} (${currentUrl})`);
    }
    const rawText = await res.text();
    if (rawText.length > 65_536) {
      throw new Error('Discovery document exceeded maximum allowed size (64KB).');
    }
    const doc = JSON.parse(rawText) as {
      issuer?: string;
      authorization_endpoint?: string;
      token_endpoint?: string;
      userinfo_endpoint?: string;
      scopes_supported?: string[];
      code_challenge_methods_supported?: string[];
    };

    if (!doc.authorization_endpoint || !doc.token_endpoint) {
      throw new Error('Discovery document is missing authorization_endpoint or token_endpoint.');
    }

    const supportedScopes = Array.isArray(doc.scopes_supported) ? doc.scopes_supported : [];
    const preferredScopes = ['openid', 'profile', 'email'].filter((s) =>
      supportedScopes.length > 0 ? supportedScopes.includes(s) : true
    );
    const scopes = preferredScopes.length > 0 ? preferredScopes.join(' ') : 'openid profile email';
    const usePkce =
      !Array.isArray(doc.code_challenge_methods_supported) ||
      doc.code_challenge_methods_supported.includes('S256');

    return {
      issuer: (doc.issuer || cleaned).replace(/\/+$/, ''),
      authorizationUrl: doc.authorization_endpoint,
      tokenUrl: doc.token_endpoint,
      userInfoUrl: doc.userinfo_endpoint || '',
      scopes,
      usePkce
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('OIDC discovery timed out after 8 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function safeDecryptSecret(raw: string): string {
  if (!raw) return '';
  try {
    return decryptSecret(raw);
  } catch {
    return raw;
  }
}

async function getLegacyBuiltInProvider(
  slug: 'github' | 'google'
): Promise<ResolvedOAuthProvider | null> {
  if (slug === 'github') {
    const clientId =
      (await getSetting('oauth.github.clientId')) || getRuntimeEnv('GITHUB_CLIENT_ID') || '';
    const clientSecret =
      (await getSetting('oauth.github.clientSecret')) ||
      getRuntimeEnv('GITHUB_CLIENT_SECRET') ||
      '';
    if (!clientId || !clientSecret) return null;
    const preset = OAUTH_PROVIDER_PRESETS.github;
    return {
      id: 'legacy-github',
      slug: 'github',
      name: preset.name,
      kind: 'github',
      issuerUrl: preset.issuerUrl,
      authorizationUrl: preset.authorizationUrl,
      tokenUrl: preset.tokenUrl,
      userInfoUrl: preset.userInfoUrl,
      scopes: preset.scopes,
      clientId,
      clientSecret,
      logoDataUrl: null,
      usePkce: false,
      enabled: true,
      signupBonusQuota: 0
    };
  }
  const clientId =
    (await getSetting('oauth.google.clientId')) || getRuntimeEnv('GOOGLE_CLIENT_ID') || '';
  const clientSecret =
    (await getSetting('oauth.google.clientSecret')) || getRuntimeEnv('GOOGLE_CLIENT_SECRET') || '';
  if (!clientId || !clientSecret) return null;
  const preset = OAUTH_PROVIDER_PRESETS.google;
  return {
    id: 'legacy-google',
    slug: 'google',
    name: preset.name,
    kind: 'google',
    issuerUrl: preset.issuerUrl,
    authorizationUrl: preset.authorizationUrl,
    tokenUrl: preset.tokenUrl,
    userInfoUrl: preset.userInfoUrl,
    scopes: preset.scopes,
    clientId,
    clientSecret,
    logoDataUrl: null,
    usePkce: true,
    enabled: true,
    signupBonusQuota: 0
  };
}

export async function listActiveOAuthProviders(): Promise<PublicOAuthProviderItem[]> {
  const result: PublicOAuthProviderItem[] = [];
  const seenSlugs = new Set<string>();

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(oauthProviders)
      .orderBy(asc(oauthProviders.sortOrder), asc(oauthProviders.createdAt))
      .all();

    for (const r of rows) {
      seenSlugs.add(r.slug);
      if (!r.enabled || !r.clientId.trim()) continue;
      result.push({
        slug: r.slug,
        name: r.name,
        kind: r.kind,
        logoDataUrl: r.logoDataUrl ?? null
      });
    }
  } catch {
    // Table may not exist yet in early test contexts
  }

  for (const legacySlug of ['github', 'google'] as const) {
    if (seenSlugs.has(legacySlug)) continue;
    const legacy = await getLegacyBuiltInProvider(legacySlug);
    if (legacy) {
      result.push({
        slug: legacy.slug,
        name: legacy.name,
        kind: legacy.kind,
        logoDataUrl: null
      });
    }
  }

  return result;
}

export async function resolveOAuthProviderBySlug(
  rawSlug: string
): Promise<ResolvedOAuthProvider | null> {
  const slug = normalizeProviderSlug(rawSlug);
  if (!slug) return null;

  try {
    const db = getDb();
    const row = await db.select().from(oauthProviders).where(eq(oauthProviders.slug, slug)).get();
    if (row) {
      if (!row.enabled || !row.clientId.trim()) return null;
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        kind: row.kind,
        issuerUrl: row.issuerUrl,
        authorizationUrl: row.authorizationUrl,
        tokenUrl: row.tokenUrl,
        userInfoUrl: row.userInfoUrl,
        scopes: row.scopes,
        clientId: row.clientId.trim(),
        clientSecret: safeDecryptSecret(row.clientSecret),
        logoDataUrl: row.logoDataUrl ?? null,
        usePkce: row.usePkce,
        enabled: row.enabled,
        signupBonusQuota: row.signupBonusQuota
      };
    }
  } catch {
    // fallback below
  }

  if (slug === 'github' || slug === 'google') {
    return getLegacyBuiltInProvider(slug);
  }
  return null;
}

export async function listOAuthProvidersForAdmin(): Promise<AdminOAuthProviderView[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(oauthProviders)
    .orderBy(asc(oauthProviders.sortOrder), asc(oauthProviders.createdAt))
    .all();

  return rows.map((r) => {
    const plainSecret = safeDecryptSecret(r.clientSecret);
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      kind: r.kind,
      issuerUrl: r.issuerUrl,
      authorizationUrl: r.authorizationUrl,
      tokenUrl: r.tokenUrl,
      userInfoUrl: r.userInfoUrl,
      scopes: r.scopes,
      clientId: r.clientId,
      clientSecretMasked: maskSecret(plainSecret),
      hasClientSecret: Boolean(plainSecret),
      logoDataUrl: r.logoDataUrl ?? null,
      usePkce: r.usePkce,
      enabled: r.enabled,
      signupBonusQuota: r.signupBonusQuota,
      sortOrder: r.sortOrder,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString()
    };
  });
}

export interface UpsertOAuthProviderInput {
  slug: string;
  name: string;
  kind: OAuthProviderKind;
  issuerUrl?: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes?: string;
  clientId: string;
  clientSecret?: string;
  logoDataUrl?: string | null;
  usePkce?: boolean;
  enabled?: boolean;
  sortOrder?: number;
  /** Extra domain quota for users registering via this provider (0 = no bonus) */
  signupBonusQuota?: number;
}

export async function createOAuthProvider(
  input: UpsertOAuthProviderInput
): Promise<AdminOAuthProviderView> {
  const db = getDb();
  const slug = normalizeProviderSlug(input.slug || input.name);
  if (!slug) {
    throw new Error('Provider slug must contain lowercase letters, numbers, or hyphens.');
  }
  const existing = await db
    .select()
    .from(oauthProviders)
    .where(eq(oauthProviders.slug, slug))
    .get();
  if (existing) {
    throw new Error(`An OAuth provider with slug "${slug}" already exists.`);
  }

  const logoDataUrl = validateLogoDataUrl(input.logoDataUrl);
  const now = new Date();
  const id = crypto.randomUUID();
  const encryptedSecret = input.clientSecret?.trim()
    ? encryptSecret(input.clientSecret.trim())
    : '';

  await db
    .insert(oauthProviders)
    .values({
      id,
      slug,
      name: input.name.trim(),
      kind: input.kind,
      issuerUrl: (input.issuerUrl || '').trim().replace(/\/+$/, ''),
      authorizationUrl: input.authorizationUrl.trim(),
      tokenUrl: input.tokenUrl.trim(),
      userInfoUrl: input.userInfoUrl.trim(),
      scopes: (input.scopes || 'openid profile email').trim(),
      clientId: input.clientId.trim(),
      clientSecret: encryptedSecret,
      logoDataUrl,
      usePkce: input.usePkce ?? input.kind !== 'github',
      enabled: input.enabled ?? true,
      sortOrder: input.sortOrder ?? 100,
      signupBonusQuota: Math.max(0, Math.floor(input.signupBonusQuota ?? 0)),
      createdAt: now,
      updatedAt: now
    })
    .run();

  const all = await listOAuthProvidersForAdmin();
  return all.find((p) => p.id === id)!;
}

export async function updateOAuthProvider(
  id: string,
  patch: Partial<UpsertOAuthProviderInput>
): Promise<AdminOAuthProviderView> {
  const db = getDb();
  const existing = await db.select().from(oauthProviders).where(eq(oauthProviders.id, id)).get();
  if (!existing) {
    throw new Error('OAuth provider not found.');
  }

  const nextSlug = patch.slug !== undefined ? normalizeProviderSlug(patch.slug) : existing.slug;
  if (!nextSlug) {
    throw new Error('Provider slug is invalid.');
  }
  if (nextSlug !== existing.slug) {
    const conflict = await db
      .select()
      .from(oauthProviders)
      .where(eq(oauthProviders.slug, nextSlug))
      .get();
    if (conflict && conflict.id !== id) {
      throw new Error(`An OAuth provider with slug "${nextSlug}" already exists.`);
    }
  }

  const updateValues: Partial<typeof oauthProviders.$inferInsert> = {
    slug: nextSlug,
    updatedAt: new Date()
  };

  if (patch.name !== undefined) updateValues.name = patch.name.trim();
  if (patch.kind !== undefined) updateValues.kind = patch.kind;
  if (patch.issuerUrl !== undefined) {
    updateValues.issuerUrl = patch.issuerUrl.trim().replace(/\/+$/, '');
  }
  if (patch.authorizationUrl !== undefined) {
    updateValues.authorizationUrl = patch.authorizationUrl.trim();
  }
  if (patch.tokenUrl !== undefined) updateValues.tokenUrl = patch.tokenUrl.trim();
  if (patch.userInfoUrl !== undefined) updateValues.userInfoUrl = patch.userInfoUrl.trim();
  if (patch.scopes !== undefined) updateValues.scopes = patch.scopes.trim();
  if (patch.clientId !== undefined) updateValues.clientId = patch.clientId.trim();
  if (patch.clientSecret && patch.clientSecret.trim().length > 0) {
    updateValues.clientSecret = encryptSecret(patch.clientSecret.trim());
  }
  if (patch.logoDataUrl !== undefined) {
    updateValues.logoDataUrl = validateLogoDataUrl(patch.logoDataUrl);
  }
  if (patch.usePkce !== undefined) updateValues.usePkce = patch.usePkce;
  if (patch.enabled !== undefined) updateValues.enabled = patch.enabled;
  if (patch.sortOrder !== undefined) updateValues.sortOrder = patch.sortOrder;
  if (patch.signupBonusQuota !== undefined) {
    updateValues.signupBonusQuota = Math.max(0, Math.floor(patch.signupBonusQuota));
  }

  await db.update(oauthProviders).set(updateValues).where(eq(oauthProviders.id, id)).run();

  const all = await listOAuthProvidersForAdmin();
  return all.find((p) => p.id === id)!;
}

export async function deleteOAuthProvider(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.select().from(oauthProviders).where(eq(oauthProviders.id, id)).get();
  if (!existing) {
    throw new Error('OAuth provider not found.');
  }
  await db.delete(oauthProviders).where(eq(oauthProviders.id, id)).run();
}
