import { asc, eq } from 'drizzle-orm';
import { getDb, getRuntimeEnv } from '@/db';
import { oauthProviders, settings, users } from '@/db/schema';
import { decryptSecret, encryptSecret, maskSecret } from '@/core/crypto/secrets';
import { hasAdminLinkedOAuth } from '@/core/auth/admin-security';
import type { PublicOAuthProviderItem } from '@/services/oauth-providers';

export const ENCRYPTED_SETTING_KEYS = new Set<string>([
  'pfs.apiToken',
  'pfs.webhookSecret',
  'oauth.github.clientSecret',
  'oauth.google.clientSecret',
  'smtp.pass'
]);

export const DEFAULT_SETTINGS: Record<string, string> = {
  'app.setupCompleted': 'false',
  'app.publicUrl': '',
  'brand.name': 'PFS Registry',
  'brand.copyright': '© PFS Registry. All rights reserved.',
  'brand.contactEmail': '',
  'brand.theme': 'vercel',
  'analytics.gaId': '',
  'pfs.apiBaseUrl': 'https://s.eus',
  'pfs.apiToken': '',
  'pfs.webhookSecret': '',
  'pfs.webhookId': '',
  'pfs.webhookUrl': '',
  'quota.initialPerUser': '2',
  'invite.enabled': 'true',
  'invite.onlyMode': 'false',
  'invite.rewardQuota': '1',
  'links.telegram': '',
  'links.forum': '',
  'links.homepage': '',
  'oauth.github.clientId': '',
  'oauth.github.clientSecret': '',
  'oauth.google.clientId': '',
  'oauth.google.clientSecret': '',
  'auth.requireGithubVerify': 'false',
  'auth.githubMinAgeMonths': '0',
  'smtp.host': '',
  'smtp.port': '443',
  'smtp.secure': 'true',
  'smtp.user': '',
  'smtp.pass': '',
  'smtp.fromEmail': '',
  'smtp.fromName': 'PFS Registry',
  'domains.suspendedNameservers': '',
  'dns.disabledNsPresets': '[]'
};

export async function getAllSettingsMap(): Promise<Map<string, string>> {
  const db = getDb();
  const rows = await db.select().from(settings).all();
  const map = new Map<string, string>(Object.entries(DEFAULT_SETTINGS));
  for (const row of rows) {
    if (row.encrypted) {
      try {
        map.set(row.key, decryptSecret(row.value));
      } catch {
        map.set(row.key, '');
      }
    } else {
      map.set(row.key, row.value);
    }
  }
  return map;
}

export async function getSetting(key: string): Promise<string> {
  const db = getDb();
  const row = await db.select().from(settings).where(eq(settings.key, key)).get();
  if (!row) {
    return DEFAULT_SETTINGS[key] ?? '';
  }
  if (row.encrypted) {
    try {
      return decryptSecret(row.value);
    } catch {
      return '';
    }
  }
  return row.value;
}

export async function getSettingBool(key: string): Promise<boolean> {
  return (await getSetting(key)) === 'true';
}

export async function getSettingInt(key: string, fallback = 0): Promise<number> {
  const parsed = Number.parseInt(await getSetting(key), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function setSetting(key: string, rawValue: string | number | boolean): Promise<void> {
  const db = getDb();
  const stringValue = String(rawValue);
  const shouldEncrypt = ENCRYPTED_SETTING_KEYS.has(key) && stringValue.length > 0;
  const storedValue = shouldEncrypt ? encryptSecret(stringValue) : stringValue;
  const now = new Date();

  await db
    .insert(settings)
    .values({
      key,
      value: storedValue,
      encrypted: shouldEncrypt,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: settings.key,
      set: {
        value: storedValue,
        encrypted: shouldEncrypt,
        updatedAt: now
      }
    })
    .run();
}

export async function setSettings(
  entries: Record<string, string | number | boolean | undefined>
): Promise<void> {
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) continue;
    await setSetting(key, value);
  }
}

export async function isSetupCompleted(): Promise<boolean> {
  return getSettingBool('app.setupCompleted');
}

export interface PublicSiteConfig {
  setupCompleted: boolean;
  appPublicUrl: string;
  brandName: string;
  copyrightName: string;
  contactEmail: string;
  uiTheme: string;
  gaId: string;
  initialUserQuota: number;
  inviteEnabled: boolean;
  inviteOnlyMode: boolean;
  inviteRewardQuota: number;
  telegramUrl: string;
  forumUrl: string;
  homepageUrl: string;
  oauthProviders: {
    github: boolean;
    google: boolean;
  };
  oauthProviderList?: PublicOAuthProviderItem[];
  requireGithubVerify: boolean;
  githubMinAgeMonths: number;
  disabledNsPresets?: string[];
  adminPasswordLoginEnabled?: boolean;
}

export async function getPrimaryAdminEmail(): Promise<string> {
  try {
    const db = getDb();
    const admin = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.role, 'admin'))
      .orderBy(asc(users.createdAt))
      .limit(1)
      .get();
    return admin?.email?.trim() ?? '';
  } catch {
    return '';
  }
}

export async function getResolvedContactEmail(map?: Map<string, string>): Promise<string> {
  const brandEmail = map
    ? (map.get('brand.contactEmail') ?? '')
    : await getSetting('brand.contactEmail');
  if (brandEmail.trim()) return brandEmail.trim();
  const adminEmail = await getPrimaryAdminEmail();
  if (adminEmail) return adminEmail;
  const smtpFrom = map ? (map.get('smtp.fromEmail') ?? '') : await getSetting('smtp.fromEmail');
  if (smtpFrom.trim()) return smtpFrom.trim();
  return getRuntimeEnv('SUPPORT_EMAIL')?.trim() || '';
}

export async function getResolvedPublicAppUrl(fallbackOrigin?: string): Promise<string> {
  const configured = (await getSetting('app.publicUrl')).trim().replace(/\/+$/, '');
  if (configured) return configured;
  const envUrl = (getRuntimeEnv('NEXT_PUBLIC_APP_URL') || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  return (fallbackOrigin || '').trim().replace(/\/+$/, '');
}

function intFrom(map: Map<string, string>, key: string, fallback: number): number {
  const parsed = Number.parseInt(map.get(key) ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseStringArrayJson(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function getPublicSiteConfig(): Promise<PublicSiteConfig> {
  const map = await getAllSettingsMap();
  const githubId = map.get('oauth.github.clientId') || getRuntimeEnv('GITHUB_CLIENT_ID') || '';
  const githubSecret =
    map.get('oauth.github.clientSecret') || getRuntimeEnv('GITHUB_CLIENT_SECRET') || '';
  const googleId = map.get('oauth.google.clientId') || getRuntimeEnv('GOOGLE_CLIENT_ID') || '';
  const googleSecret =
    map.get('oauth.google.clientSecret') || getRuntimeEnv('GOOGLE_CLIENT_SECRET') || '';

  const oauthProviderList: PublicOAuthProviderItem[] = [];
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
      oauthProviderList.push({
        slug: r.slug,
        name: r.name,
        kind: r.kind,
        logoDataUrl: r.logoDataUrl ?? null
      });
    }
  } catch {
    // Table may not exist yet in early unit tests
  }

  if (!seenSlugs.has('github') && githubId && githubSecret) {
    oauthProviderList.push({ slug: 'github', name: 'GitHub', kind: 'github', logoDataUrl: null });
  }
  if (!seenSlugs.has('google') && googleId && googleSecret) {
    oauthProviderList.push({ slug: 'google', name: 'Google', kind: 'google', logoDataUrl: null });
  }

  const hasGithub = oauthProviderList.some((p) => p.kind === 'github' || p.slug === 'github');
  const hasGoogle = oauthProviderList.some((p) => p.kind === 'google' || p.slug === 'google');

  const contactEmail = await getResolvedContactEmail(map);
  const adminPasswordLoginEnabled = !(await hasAdminLinkedOAuth());

  return {
    setupCompleted: map.get('app.setupCompleted') === 'true',
    appPublicUrl: (map.get('app.publicUrl') || getRuntimeEnv('NEXT_PUBLIC_APP_URL') || '')
      .trim()
      .replace(/\/+$/, ''),
    brandName: map.get('brand.name') || 'PFS Registry',
    copyrightName: map.get('brand.copyright') || '© PFS Registry',
    contactEmail,
    uiTheme: map.get('brand.theme') || 'vercel',
    gaId: (map.get('analytics.gaId') || '').trim(),
    initialUserQuota: intFrom(map, 'quota.initialPerUser', 2),
    inviteEnabled: map.get('invite.enabled') === 'true',
    inviteOnlyMode: map.get('invite.onlyMode') === 'true',
    inviteRewardQuota: intFrom(map, 'invite.rewardQuota', 1),
    telegramUrl: map.get('links.telegram') || '',
    forumUrl: map.get('links.forum') || '',
    homepageUrl: map.get('links.homepage') || '',
    oauthProviders: {
      github: hasGithub,
      google: hasGoogle
    },
    oauthProviderList,
    requireGithubVerify: map.get('auth.requireGithubVerify') === 'true',
    githubMinAgeMonths: intFrom(map, 'auth.githubMinAgeMonths', 0),
    disabledNsPresets: parseStringArrayJson(map.get('dns.disabledNsPresets')),
    adminPasswordLoginEnabled
  };
}

export function deriveAlignedWebhookUrl(publicUrl: string): string {
  const clean = publicUrl.trim().replace(/\/+$/, '');
  return clean ? `${clean}/api/webhooks/pfs` : '';
}

export async function getAdminSettingsSnapshot() {
  const map = await getAllSettingsMap();
  const appPublicUrl = (map.get('app.publicUrl') || '').trim().replace(/\/+$/, '');
  const pfsToken = map.get('pfs.apiToken') || '';
  const pfsWebhookSecret = map.get('pfs.webhookSecret') || '';
  const ghSecret = map.get('oauth.github.clientSecret') || '';
  const googleSecret = map.get('oauth.google.clientSecret') || '';
  const smtpPass = map.get('smtp.pass') || '';

  return {
    appPublicUrl,
    brandName: map.get('brand.name') || '',
    copyrightName: map.get('brand.copyright') || '',
    contactEmail: map.get('brand.contactEmail') || (await getPrimaryAdminEmail()),
    uiTheme: map.get('brand.theme') || 'vercel',
    gaId: map.get('analytics.gaId') || '',
    pfsApiBaseUrl: map.get('pfs.apiBaseUrl') || '',
    pfsApiTokenMasked: maskSecret(pfsToken),
    pfsApiTokenConfigured: Boolean(pfsToken),
    pfsWebhookSecretMasked: maskSecret(pfsWebhookSecret),
    pfsWebhookSecretConfigured: Boolean(pfsWebhookSecret),
    pfsWebhookId: map.get('pfs.webhookId') || '',
    pfsWebhookUrl: map.get('pfs.webhookUrl') || deriveAlignedWebhookUrl(appPublicUrl),
    initialUserQuota: intFrom(map, 'quota.initialPerUser', 2),
    inviteEnabled: map.get('invite.enabled') === 'true',
    inviteOnlyMode: map.get('invite.onlyMode') === 'true',
    inviteRewardQuota: intFrom(map, 'invite.rewardQuota', 1),
    telegramUrl: map.get('links.telegram') || '',
    forumUrl: map.get('links.forum') || '',
    homepageUrl: map.get('links.homepage') || '',
    oauthGithubClientId: map.get('oauth.github.clientId') || '',
    oauthGithubClientSecretMasked: maskSecret(ghSecret),
    oauthGoogleClientId: map.get('oauth.google.clientId') || '',
    oauthGoogleClientSecretMasked: maskSecret(googleSecret),
    requireGithubVerify: map.get('auth.requireGithubVerify') === 'true',
    githubMinAgeMonths: intFrom(map, 'auth.githubMinAgeMonths', 0),
    smtpHost: map.get('smtp.host') || '',
    smtpPort: intFrom(map, 'smtp.port', 443),
    smtpSecure: map.get('smtp.secure') === 'true',
    smtpUser: map.get('smtp.user') || '',
    smtpPassMasked: maskSecret(smtpPass),
    smtpFromEmail: map.get('smtp.fromEmail') || '',
    smtpFromName: map.get('smtp.fromName') || '',
    suspendedNameservers: map.get('domains.suspendedNameservers') || '',
    disabledNsPresets: parseStringArrayJson(map.get('dns.disabledNsPresets'))
  };
}
