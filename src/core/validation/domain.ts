import { z } from 'zod';
import { WHOIS_COUNTRY_CODES } from './countries';
import { normalizeDnsHostname } from './ns-presets';

export const MIN_NAMESERVERS = 2;
export const MAX_NAMESERVERS = 4;
export const MIN_REG_YEARS = 1;
export const MAX_REG_YEARS = 3;
export const RENEWAL_WINDOW_MONTHS = 12;
export const RENEWAL_EXTEND_MONTHS = 12;

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const E164_RE = /^\+[0-9]{6,15}$/;

export const domainLabelSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Domain label is required')
  .max(63, 'Domain label must be at most 63 characters')
  .regex(LABEL_RE, 'Use letters, numbers, and hyphens (cannot start or end with a hyphen)');

export const nameserverHostSchema = z
  .string()
  .trim()
  .transform(normalizeDnsHostname)
  .refine((v) => HOSTNAME_RE.test(v), 'Invalid nameserver hostname (e.g. ns1.example.com)');

export const nameserversSchema = z
  .array(nameserverHostSchema)
  .min(MIN_NAMESERVERS, `At least ${MIN_NAMESERVERS} nameservers are required`)
  .max(MAX_NAMESERVERS, `At most ${MAX_NAMESERVERS} nameservers are allowed`)
  .refine((arr) => new Set(arr).size === arr.length, 'Duplicate nameservers are not allowed');

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v.length > 0 ? v : undefined))
    .optional();

const optionalE164 = z
  .string()
  .trim()
  .max(32)
  .transform((v) => (v.length > 0 ? v : undefined))
  .refine(
    (v) => v === undefined || E164_RE.test(v),
    'Phone/Fax must be in E.164 format (e.g. +14155551234)'
  )
  .optional();

export const whoisContactFieldsSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  email: z.string().trim().max(255).email('Invalid email address'),
  country: z
    .string()
    .trim()
    .length(2, 'Select a valid 2-letter country code')
    .transform((v) => v.toUpperCase())
    .refine((v) => WHOIS_COUNTRY_CODES.has(v), 'Unsupported ISO country code'),
  province: z.string().trim().min(1, 'State / Province is required').max(80),
  city: z.string().trim().min(1, 'City is required').max(80),
  address1: optionalTrimmed(160),
  address2: optionalTrimmed(160),
  phone: optionalE164,
  fax: optionalE164
});

export type WhoisContactFields = z.infer<typeof whoisContactFieldsSchema>;

export const whoisRegistrationInputSchema = z
  .object({
    contactId: z.string().min(1).optional(),
    contact: whoisContactFieldsSchema.optional(),
    label: optionalTrimmed(60)
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.contactId) === Boolean(v.contact)) {
      ctx.addIssue({
        code: 'custom',
        path: ['contact'],
        message: 'Provide either an existing holder contactId or new holder contact details'
      });
    }
  });

export const domainCheckQuerySchema = z.object({
  suffixId: z.string().min(1, 'Suffix is required'),
  label: domainLabelSchema
});

export const domainRegisterInputSchema = z.object({
  suffixId: z.string().min(1, 'Suffix is required'),
  label: domainLabelSchema,
  years: z.coerce.number().int().min(MIN_REG_YEARS).max(MAX_REG_YEARS),
  nameservers: nameserversSchema.optional(),
  whois: whoisRegistrationInputSchema
});

export const domainUpdateNsSchema = z.object({
  nameservers: nameserversSchema
});

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : ''))
  .refine((v) => {
    if (!v) return true;
    try {
      const parsed = new URL(v);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Must be a valid http:// or https:// URL');

export const setupWizardSchema = z.object({
  adminName: z.string().trim().min(2, 'Admin name must be at least 2 characters').max(80),
  adminEmail: z.string().trim().email('Valid admin email is required'),
  adminPassword: z.string().min(8, 'Admin password must be at least 8 characters').max(128),
  brandName: z.string().trim().min(1, 'Brand name is required').max(80),
  copyrightName: z.string().trim().min(1, 'Copyright name is required').max(120),
  contactEmail: z
    .string()
    .trim()
    .max(255)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Valid contact email is required')
    .default(''),
  pfsApiBaseUrl: z.string().trim().url('Valid PFS API base URL is required (e.g. https://s.eus)'),
  pfsApiToken: z.string().trim().min(8, 'PFS API Bearer token is required'),
  pfsWebhookSecret: z.string().trim().max(256).default(''),
  pfsWebhookId: z.string().trim().max(128).default(''),
  pfsWebhookUrl: safeHttpUrlSchema.default(''),
  initialUserQuota: z.coerce.number().int().min(0).max(1000).default(2),
  inviteEnabled: z.boolean().default(true),
  inviteOnlyMode: z.boolean().default(false),
  inviteRewardQuota: z.coerce.number().int().min(0).max(100).default(1),
  telegramUrl: safeHttpUrlSchema.default(''),
  forumUrl: safeHttpUrlSchema.default(''),
  homepageUrl: safeHttpUrlSchema.default(''),
  smtpHost: z.string().trim().max(255).default(''),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
  smtpSecure: z.boolean().default(false),
  smtpUser: z.string().trim().max(255).default(''),
  smtpPass: z.string().max(512).default(''),
  smtpFromEmail: z
    .string()
    .trim()
    .max(255)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Valid SMTP From email is required')
    .default(''),
  smtpFromName: z.string().trim().max(120).default(''),
  suffixes: z
    .array(
      z.object({
        upstreamSuffixId: z.string().min(1),
        suffix: z.string().trim().min(3),
        suffixUnicode: z.string().trim().min(3),
        source: z.enum(['official', 'byos']).default('byos'),
        visibility: z.enum(['shared', 'private']).default('shared'),
        enabled: z.boolean().default(true),
        maxPerUser: z.coerce.number().int().min(1).max(1000).nullable().optional(),
        minLabelLength: z.coerce.number().int().min(1).max(63).default(1),
        maxLabelLength: z.coerce.number().int().min(1).max(63).default(63),
        externalNsForbidden: z.boolean().default(false),
        dnssecAvailable: z.boolean().default(false)
      })
    )
    .default([])
});

/**
 * Google tag ID accepted by gtag.js: G- (GA4), GT- (Google tag), GTM- (Tag Manager container),
 * AW- (Google Ads) and UA- (legacy Universal Analytics). Keep in sync with
 * src/components/analytics/google-analytics.tsx (VALID_GA_ID).
 */
export const GA_TAG_ID_RE = /^(?:GTM|G|GT|AW|UA)-[A-Z0-9-]+$/i;

export const adminSettingsUpdateSchema = z.object({
  appPublicUrl: safeHttpUrlSchema.optional(),
  brandName: z.string().trim().min(1).max(80).optional(),
  copyrightName: z.string().trim().min(1).max(120).optional(),
  contactEmail: z
    .string()
    .trim()
    .max(255)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Valid contact email is required')
    .optional(),
  uiTheme: z.string().trim().min(1).max(40).optional(),
  gaId: z
    .string()
    .trim()
    .max(40)
    .refine(
      (v) => !v || GA_TAG_ID_RE.test(v),
      'Valid Google tag ID (e.g. G-XXXXXXXXXX or GTM-XXXXXXX) is required'
    )
    .optional(),
  pfsApiBaseUrl: safeHttpUrlSchema.optional(),
  pfsApiToken: z.string().trim().optional(),
  pfsWebhookSecret: z.string().trim().optional(),
  pfsWebhookId: z.string().trim().max(128).optional(),
  pfsWebhookUrl: safeHttpUrlSchema.optional(),
  initialUserQuota: z.coerce.number().int().min(0).max(1000).optional(),
  inviteEnabled: z.boolean().optional(),
  inviteOnlyMode: z.boolean().optional(),
  inviteRewardQuota: z.coerce.number().int().min(0).max(100).optional(),
  telegramUrl: safeHttpUrlSchema.optional(),
  forumUrl: safeHttpUrlSchema.optional(),
  homepageUrl: safeHttpUrlSchema.optional(),
  oauthGithubClientId: z.string().trim().optional(),
  oauthGithubClientSecret: z.string().trim().optional(),
  oauthGoogleClientId: z.string().trim().optional(),
  oauthGoogleClientSecret: z.string().trim().optional(),
  requireGithubVerify: z.boolean().optional(),
  githubMinAgeMonths: z.coerce.number().int().min(0).max(120).optional(),
  smtpHost: z.string().trim().optional(),
  smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
  smtpSecure: z.boolean().optional(),
  smtpUser: z.string().trim().optional(),
  smtpPass: z.string().optional(),
  smtpFromEmail: z.string().trim().optional(),
  smtpFromName: z.string().trim().optional(),
  suspendedNameservers: z.string().trim().optional(),
  disabledNsPresets: z.array(z.string().trim().max(32)).max(20).optional()
});

export const adminSuffixUpsertSchema = z.object({
  upstreamSuffixId: z.string().trim().min(1),
  suffix: z.string().trim().min(3).max(253),
  suffixUnicode: z.string().trim().min(3).max(253).optional(),
  source: z.enum(['official', 'byos']).default('byos'),
  visibility: z.enum(['shared', 'private']).default('shared'),
  enabled: z.boolean().default(true),
  maxPerUser: z.coerce.number().int().min(1).max(1000).nullable().optional(),
  minLabelLength: z.coerce.number().int().min(1).max(63).default(1),
  maxLabelLength: z.coerce.number().int().min(1).max(63).default(63),
  externalNsForbidden: z.boolean().default(false),
  dnssecAvailable: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(100)
});

export const adminUserActionSchema = z.object({
  action: z.enum(['ban', 'unban', 'set_quota', 'set_role']),
  reason: z.string().trim().max(300).optional(),
  domainQuota: z.coerce.number().int().min(0).max(10000).optional(),
  role: z.enum(['user', 'admin']).optional()
});

export const adminDomainUpdateSchema = z.object({
  status: z.enum(['active', 'suspended', 'expired', 'released']).optional(),
  suspendReason: z.string().trim().max(300).optional(),
  nameservers: nameserversSchema.optional()
});

/**
 * Checks whether a domain is eligible for renewal:
 * Remaining validity must be strictly less than 12 months (365 days).
 */
export function isDomainRenewable(expiresAt: Date | number, now: Date = new Date()): boolean {
  const exp = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  const threshold = new Date(now);
  threshold.setMonth(threshold.getMonth() + RENEWAL_WINDOW_MONTHS);
  return exp.getTime() < threshold.getTime();
}
