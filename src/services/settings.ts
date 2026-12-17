import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { oauthProviders, settings, users } from '@/db/schema';
import { decryptSecret, encryptSecret, maskSecret } from '@/core/crypto/secrets';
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
  'smtp.port': '587',
  'smtp.secure': 'false',
  'smtp.user': '',
  'smtp.pass': '',
  'smtp.fromEmail': '',
  'smtp.fromName': 'PFS Registry',
  'domains.suspendedNameservers': ''
};

export function getSetting(key: string): string {
  const db = getDb();
  const row = db.select().from(settings).where(eq(settings.key, key)).get();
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

export function getSettingBool(key: string): boolean {
  return getSetting(key) === 'true';
}

export function getSettingInt(key: string, fallback = 0): number {
  const n = Number.parseInt(getSetting(key), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function setSetting(key: string, rawValue: string): void {
  const db = getDb();
  const encrypted = ENCRYPTED_SETTING_KEYS.has(key);
  const value = encrypted && rawValue ? encryptSecret(rawValue) : rawValue;
  const now = new Date();
  db.insert(settings)
    .values({ key, value, encrypted, updatedAt: now })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, encrypted, updatedAt: now }
    })
    .run();
}

export function setSettings(entries: Record<string, string | number | boolean | undefined>): void {
  for (const [key, val] of Object.entries(entries)) {
    if (val === undefined) continue;
    setSetting(key, String(val));
  }
}

export function setSettingsInTx(
  tx: Pick<ReturnType<typeof getDb>, 'insert'>,
  entries: Record<string, string | number | boolean | undefined>
): void {
  const now = new Date();
  for (const [key, val] of Object.entries(entries)) {
    if (val === undefined) continue;
    const rawValue = String(val);
    const encrypted = ENCRYPTED_SETTING_KEYS.has(key);
    const value = encrypted && rawValue ? encryptSecret(rawValue) : rawValue;
    tx.insert(settings)
      .values({ key, value, encrypted, updatedAt: now })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, encrypted, updatedAt: now }
      })
      .run();
  }
}

export function isSetupCompleted(): boolean {
  return getSettingBool('app.setupCompleted');
}

export interface PublicSiteConfig {
  setupCompleted: boolean;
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
}

export function getPrimaryAdminEmail(): string {
  try {
    const db = getDb();
    const admin = db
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

/**
 * Resolves the authoritative administrator contact email used for abuse reports,
 * contact pages, legal/DMCA notices, and Reply-To headers.
 * Priority: explicit `brand.contactEmail` -> primary admin account email -> `smtp.fromEmail` -> `SUPPORT_EMAIL`.
 */
export function getResolvedContactEmail(): string {
  return (
    getSetting('brand.contactEmail').trim() ||
    getPrimaryAdminEmail() ||
    getSetting('smtp.fromEmail').trim() ||
    process.env.SUPPORT_EMAIL?.trim() ||
    ''
  );
}

export function getPublicSiteConfig(): PublicSiteConfig {
  const githubId = getSetting('oauth.github.clientId') || process.env.GITHUB_CLIENT_ID || '';
  const githubSecret =
    getSetting('oauth.github.clientSecret') || process.env.GITHUB_CLIENT_SECRET || '';
  const googleId = getSetting('oauth.google.clientId') || process.env.GOOGLE_CLIENT_ID || '';
  const googleSecret =
    getSetting('oauth.google.clientSecret') || process.env.GOOGLE_CLIENT_SECRET || '';

  const oauthProviderList: PublicOAuthProviderItem[] = [];
  const seenSlugs = new Set<string>();
  try {
    const db = getDb();
    const rows = db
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

  const contactEmail = getResolvedContactEmail();

  return {
    setupCompleted: isSetupCompleted(),
    brandName: getSetting('brand.name') || 'PFS Registry',
    copyrightName: getSetting('brand.copyright') || '© PFS Registry',
    contactEmail,
    uiTheme: getSetting('brand.theme') || 'vercel',
    gaId: getSetting('analytics.gaId').trim(),
    initialUserQuota: getSettingInt('quota.initialPerUser', 2),
    inviteEnabled: getSettingBool('invite.enabled'),
    inviteOnlyMode: getSettingBool('invite.onlyMode'),
    inviteRewardQuota: getSettingInt('invite.rewardQuota', 1),
    telegramUrl: getSetting('links.telegram'),
    forumUrl: getSetting('links.forum'),
    homepageUrl: getSetting('links.homepage'),
    oauthProviders: {
      github: hasGithub,
      google: hasGoogle
    },
    oauthProviderList,
    requireGithubVerify: getSettingBool('auth.requireGithubVerify'),
    githubMinAgeMonths: getSettingInt('auth.githubMinAgeMonths', 0)
  };
}

export function getAdminSettingsSnapshot() {
  const pfsToken = getSetting('pfs.apiToken');
  const pfsWebhookSecret = getSetting('pfs.webhookSecret');
  const ghSecret = getSetting('oauth.github.clientSecret');
  const googleSecret = getSetting('oauth.google.clientSecret');
  const smtpPass = getSetting('smtp.pass');

  return {
    brandName: getSetting('brand.name'),
    copyrightName: getSetting('brand.copyright'),
    contactEmail: getSetting('brand.contactEmail') || getPrimaryAdminEmail(),
    uiTheme: getSetting('brand.theme') || 'vercel',
    gaId: getSetting('analytics.gaId'),
    pfsApiBaseUrl: getSetting('pfs.apiBaseUrl'),
    pfsApiTokenMasked: maskSecret(pfsToken),
    pfsApiTokenConfigured: Boolean(pfsToken),
    pfsWebhookSecretMasked: maskSecret(pfsWebhookSecret),
    pfsWebhookSecretConfigured: Boolean(pfsWebhookSecret),
    pfsWebhookId: getSetting('pfs.webhookId'),
    pfsWebhookUrl: getSetting('pfs.webhookUrl'),
    initialUserQuota: getSettingInt('quota.initialPerUser', 2),
    inviteEnabled: getSettingBool('invite.enabled'),
    inviteOnlyMode: getSettingBool('invite.onlyMode'),
    inviteRewardQuota: getSettingInt('invite.rewardQuota', 1),
    telegramUrl: getSetting('links.telegram'),
    forumUrl: getSetting('links.forum'),
    homepageUrl: getSetting('links.homepage'),
    oauthGithubClientId: getSetting('oauth.github.clientId'),
    oauthGithubClientSecretMasked: maskSecret(ghSecret),
    oauthGithubConfigured: Boolean(
      (getSetting('oauth.github.clientId') || process.env.GITHUB_CLIENT_ID) &&
      (ghSecret || process.env.GITHUB_CLIENT_SECRET)
    ),
    oauthGoogleClientId: getSetting('oauth.google.clientId'),
    oauthGoogleClientSecretMasked: maskSecret(googleSecret),
    oauthGoogleConfigured: Boolean(
      (getSetting('oauth.google.clientId') || process.env.GOOGLE_CLIENT_ID) &&
      (googleSecret || process.env.GOOGLE_CLIENT_SECRET)
    ),
    requireGithubVerify: getSettingBool('auth.requireGithubVerify'),
    githubMinAgeMonths: getSettingInt('auth.githubMinAgeMonths', 0),
    smtpHost: getSetting('smtp.host'),
    smtpPort: getSettingInt('smtp.port', 587),
    smtpSecure: getSettingBool('smtp.secure'),
    smtpUser: getSetting('smtp.user'),
    smtpPassMasked: maskSecret(smtpPass),
    smtpPassConfigured: Boolean(smtpPass),
    smtpFromEmail: getSetting('smtp.fromEmail'),
    smtpFromName: getSetting('smtp.fromName'),
    suspendedNameservers: getSetting('domains.suspendedNameservers')
  };
}
