import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

/**
 * Users table.
 * Regular users register/sign in exclusively via OAuth (GitHub / Google).
 * Admin accounts created during Setup may also sign in with admin credentials or bind OAuth.
 */
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    avatarUrl: text('avatar_url'),
    role: text('role', { enum: ['user', 'admin'] })
      .notNull()
      .default('user'),
    /** Only populated for admin accounts created via initial setup */
    passwordHash: text('password_hash'),
    /** Total domain registration quota for this user */
    domainQuota: integer('domain_quota').notNull().default(2),
    /** Unique referral code for invite links */
    inviteCode: text('invite_code').notNull(),
    /** User ID of who invited this user (nullable) */
    invitedById: text('invited_by_id'),
    /** Preferred locale (zh-CN, en, ja, ko, ru) */
    locale: text('locale').default('en'),
    /** Non-null when user is banned; blocks login and cascades domain suspension */
    bannedAt: integer('banned_at', { mode: 'timestamp_ms' }),
    banReason: text('ban_reason'),
    /** 1:1 GitHub developer verification fields */
    githubAccountId: text('github_account_id'),
    githubUsername: text('github_username'),
    githubCreatedAt: integer('github_created_at', { mode: 'timestamp_ms' }),
    githubVerifiedAt: integer('github_verified_at', { mode: 'timestamp_ms' }),
    lastLoginIp: text('last_login_ip'),
    lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('users_email_idx').on(t.email),
    uniqueIndex('users_invite_code_idx').on(t.inviteCode),
    uniqueIndex('users_github_account_id_idx').on(t.githubAccountId)
  ]
);

/**
 * OAuth provider bindings (SEUS, GitHub, Google, and custom OAuth2/OIDC providers).
 */
export const oauthAccounts = sqliteTable(
  'oauth_accounts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    providerEmail: text('provider_email'),
    providerUsername: text('provider_username'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('oauth_provider_account_idx').on(t.provider, t.providerAccountId),
    uniqueIndex('oauth_user_provider_idx').on(t.userId, t.provider),
    index('oauth_user_id_idx').on(t.userId)
  ]
);

/**
 * Dynamic standard OAuth 2.0 / OIDC login providers configured by the administrator
 * (built-in presets for SEUS, GitHub, Google, plus any custom OIDC/OAuth2 provider).
 */
export const oauthProviders = sqliteTable(
  'oauth_providers',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['github', 'google', 'seus', 'oidc'] })
      .notNull()
      .default('oidc'),
    issuerUrl: text('issuer_url').notNull().default(''),
    authorizationUrl: text('authorization_url').notNull(),
    tokenUrl: text('token_url').notNull(),
    userInfoUrl: text('user_info_url').notNull(),
    scopes: text('scopes').notNull().default('openid profile email'),
    clientId: text('client_id').notNull().default(''),
    /** AES-256-GCM encrypted client secret */
    clientSecret: text('client_secret').notNull().default(''),
    /** Optional validated data:image/* logo shown on the sign-in button */
    logoDataUrl: text('logo_data_url'),
    /** Extra domain quota granted to users who REGISTER via this provider (0 = no bonus) */
    signupBonusQuota: integer('signup_bonus_quota').notNull().default(0),
    usePkce: integer('use_pkce', { mode: 'boolean' }).notNull().default(true),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(100),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [uniqueIndex('oauth_providers_slug_idx').on(t.slug)]
);

/**
 * Server-side sessions (token stored as SHA-256 hash).
 * Deleting a user's sessions immediately revokes access on ban.
 */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('sessions_token_hash_idx').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId)
  ]
);

/**
 * Personal API tokens (Bearer auth for the MyBlogs-compatible external API).
 * Plaintext is shown once at creation; only the SHA-256 hash is stored.
 * Tokens never grant admin role — suffix management stays session+admin-only.
 */
export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default('API Token'),
    tokenHash: text('token_hash').notNull(),
    /** Short display prefix, e.g. `pfr_a1b2c3…` */
    tokenPrefix: text('token_prefix').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' })
  },
  (t) => [
    uniqueIndex('api_tokens_hash_idx').on(t.tokenHash),
    index('api_tokens_user_id_idx').on(t.userId)
  ]
);

/**
 * Key-value system settings (with optional AES-256-GCM encryption for secrets).
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  encrypted: integer('encrypted', { mode: 'boolean' }).notNull().default(false),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
});

/**
 * Published suffixes imported/configured from PFS BYOS upstream.
 */
export const suffixes = sqliteTable(
  'suffixes',
  {
    id: text('id').primaryKey(),
    /** Upstream suffix UUID from PFS GET /api/domains/suffixes */
    upstreamSuffixId: text('upstream_suffix_id').notNull(),
    /** ASCII suffix, e.g. example.com */
    suffix: text('suffix').notNull(),
    /** Unicode display suffix */
    suffixUnicode: text('suffix_unicode').notNull(),
    /** Source from PFS: official | byos */
    source: text('source', { enum: ['official', 'byos'] })
      .notNull()
      .default('byos'),
    /** Upstream visibility: shared (public catalog) | private (owner-only, needs per-user grant) */
    visibility: text('visibility', { enum: ['shared', 'private'] })
      .notNull()
      .default('shared'),
    /** Local admin toggle: whether this suffix accepts new registrations */
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    /** Max domains per user for this specific suffix (null = unlimited within user's total quota) */
    maxPerUser: integer('max_per_user'),
    minLabelLength: integer('min_label_length').notNull().default(1),
    maxLabelLength: integer('max_label_length').notNull().default(63),
    externalNsForbidden: integer('external_ns_forbidden', { mode: 'boolean' })
      .notNull()
      .default(false),
    dnssecAvailable: integer('dnssec_available', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(100),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('suffixes_upstream_id_idx').on(t.upstreamSuffixId),
    uniqueIndex('suffixes_suffix_idx').on(t.suffix)
  ]
);

/**
 * Per-user suffix grants: private suffixes are only registrable
 * by users explicitly authorized here (plus admins).
 */
export const suffixGrants = sqliteTable(
  'suffix_grants',
  {
    id: text('id').primaryKey(),
    suffixId: text('suffix_id')
      .notNull()
      .references(() => suffixes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    grantedByUserId: text('granted_by_user_id').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('suffix_grants_suffix_user_idx').on(t.suffixId, t.userId),
    index('suffix_grants_user_id_idx').on(t.userId)
  ]
);

/**
 * WHOIS Holder contacts (mirrored with PFS /api/domains/contacts).
 */
export const whoisContacts = sqliteTable(
  'whois_contacts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Upstream contact UUID on PFS */
    upstreamContactId: text('upstream_contact_id').notNull(),
    /** Upstream PFS WHOIS handle, e.g. ABCD1234-PFS */
    handle: text('handle').notNull(),
    label: text('label'),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: text('email').notNull(),
    country: text('country').notNull(),
    province: text('province').notNull(),
    city: text('city').notNull(),
    address1: text('address1'),
    address2: text('address2'),
    phone: text('phone'),
    fax: text('fax'),
    verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('whois_contacts_upstream_id_idx').on(t.upstreamContactId),
    index('whois_contacts_user_id_idx').on(t.userId)
  ]
);

/**
 * Registered domains owned by local users and provisioned via PFS BYOS API.
 */
export const domains = sqliteTable(
  'domains',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    suffixId: text('suffix_id')
      .notNull()
      .references(() => suffixes.id, { onDelete: 'restrict' }),
    contactId: text('contact_id').references(() => whoisContacts.id, {
      onDelete: 'set null'
    }),
    /** Upstream domain UUID on PFS */
    upstreamDomainId: text('upstream_domain_id').notNull(),
    label: text('label').notNull(),
    fqdn: text('fqdn').notNull(),
    fqdnUnicode: text('fqdn_unicode').notNull(),
    status: text('status', {
      enum: ['active', 'suspended', 'expired', 'released']
    })
      .notNull()
      .default('active'),
    /** JSON array of active NS hostnames */
    nameserversJson: text('nameservers_json').notNull().default('[]'),
    /** Saved NS hostnames before suspension so unsuspending can restore them */
    suspendedNameserversJson: text('suspended_nameservers_json'),
    suspendReason: text('suspend_reason'),
    suspendedByBan: integer('suspended_by_ban', { mode: 'boolean' }).notNull().default(false),
    syncStatus: text('sync_status', { enum: ['pending', 'synced', 'failed'] })
      .notNull()
      .default('synced'),
    registeredAt: integer('registered_at', { mode: 'timestamp_ms' }).notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('domains_upstream_id_idx').on(t.upstreamDomainId),
    index('domains_user_id_idx').on(t.userId),
    index('domains_fqdn_idx').on(t.fqdn),
    index('domains_status_idx').on(t.status)
  ]
);

/**
 * Referral reward ledger (idempotent per invitee).
 */
export const referrals = sqliteTable(
  'referrals',
  {
    id: text('id').primaryKey(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inviteeId: text('invitee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inviterReward: integer('inviter_reward').notNull().default(1),
    inviteeReward: integer('invitee_reward').notNull().default(1),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('referrals_invitee_unique_idx').on(t.inviteeId),
    index('referrals_inviter_id_idx').on(t.inviterId)
  ]
);

/**
 * Outbound email delivery audit log.
 */
export const emailLogs = sqliteTable(
  'email_logs',
  {
    id: text('id').primaryKey(),
    recipient: text('recipient').notNull(),
    template: text('template').notNull(),
    subject: text('subject').notNull(),
    status: text('status', { enum: ['sent', 'failed', 'skipped'] }).notNull(),
    error: text('error'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [index('email_logs_created_at_idx').on(t.createdAt)]
);

/**
 * Security & admin audit log.
 */
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actorUserId: text('actor_user_id'),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    ipAddress: text('ip_address'),
    metadataJson: text('metadata_json'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    index('audit_logs_created_at_idx').on(t.createdAt),
    index('audit_logs_action_idx').on(t.action)
  ]
);

/**
 * Inbound PFS webhook delivery ledger (idempotent by deliveryId).
 */
export const webhookDeliveries = sqliteTable(
  'webhook_deliveries',
  {
    id: text('id').primaryKey(),
    deliveryId: text('delivery_id').notNull(),
    event: text('event').notNull(),
    status: text('status', { enum: ['processed', 'ignored', 'failed'] }).notNull(),
    summary: text('summary'),
    error: text('error'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('webhook_deliveries_delivery_id_idx').on(t.deliveryId),
    index('webhook_deliveries_created_at_idx').on(t.createdAt)
  ]
);

/**
 * Persistent per-IP lockout table for administrator email+password login.
 * 3 failed attempts -> 72-hour ban across all Cloudflare edge isolates.
 */
export const adminLoginIpLocks = sqliteTable('admin_login_ip_locks', {
  ip: text('ip').primaryKey(),
  failedCount: integer('failed_count').notNull().default(0),
  lockedUntil: integer('locked_until', { mode: 'timestamp_ms' }),
  lastAttemptAt: integer('last_attempt_at', { mode: 'timestamp_ms' }).notNull()
});

/**
 * OAuth one-time reward ledger (anti-farming).
 * One row per OAuth identity first-ever integration; `quotaAwarded > 0` marks a granted
 * channel bonus. Identity (provider + providerAccountId) is unique across the system so an
 * external account can trigger a bonus only once; a user is granted at most once.
 */
export const oauthRewardLedger = sqliteTable(
  'oauth_reward_ledger',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    quotaAwarded: integer('quota_awarded').notNull().default(0),
    /** signup | login-bind | bind | github-verify */
    reason: text('reason').notNull().default('bind'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('oauth_reward_ledger_identity_idx').on(t.provider, t.providerAccountId),
    index('oauth_reward_ledger_user_id_idx').on(t.userId)
  ]
);

/**
 * OAuth registration email verification (idempotent per OAuth identity).
 * New registrations via OAuth MUST submit + verify an email before the account is
 * created or bound — the verified email does NOT have to match the OAuth-provided one.
 */
export const pendingEmailVerifications = sqliteTable(
  'pending_email_verifications',
  {
    id: text('id').primaryKey(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    providerName: text('provider_name'),
    name: text('name').notNull(),
    username: text('username'),
    avatarUrl: text('avatar_url'),
    /** Email returned by the OAuth IdP (if any) — only used as a form suggestion */
    oauthEmail: text('oauth_email'),
    /** User-submitted email awaiting verification (null until submitted) */
    email: text('email'),
    /** SHA-256 hash of the 6-digit verification code (code itself never stored) */
    codeHash: text('code_hash'),
    attempts: integer('attempts').notNull().default(0),
    /** Invite reward inviter, resolved and validated at OAuth callback time */
    inviterId: text('inviter_id'),
    locale: text('locale'),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
  },
  (t) => [
    uniqueIndex('pending_email_provider_account_idx').on(t.provider, t.providerAccountId),
    index('pending_email_email_idx').on(t.email)
  ]
);

export type User = typeof users.$inferSelect;
export type OAuthRewardLedger = typeof oauthRewardLedger.$inferSelect;
export type PendingEmailVerification = typeof pendingEmailVerifications.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;
export type Suffix = typeof suffixes.$inferSelect;
export type SuffixGrant = typeof suffixGrants.$inferSelect;
export type WhoisContact = typeof whoisContacts.$inferSelect;
export type Domain = typeof domains.$inferSelect;
export type Referral = typeof referrals.$inferSelect;
export type EmailLog = typeof emailLogs.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
