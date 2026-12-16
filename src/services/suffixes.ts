import crypto from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains, suffixGrants, suffixes, users, type Suffix, type SuffixGrant } from '@/db/schema';
import { getRegistryDriver } from '@/core/drivers/registry';
import { ApiError } from '@/core/auth/guards';

export function listEnabledSuffixes(): Suffix[] {
  const db = getDb();
  return db
    .select()
    .from(suffixes)
    .where(eq(suffixes.enabled, true))
    .orderBy(asc(suffixes.sortOrder), asc(suffixes.suffix))
    .all();
}

export function listAllSuffixesWithCounts() {
  const db = getDb();
  const rows = db
    .select()
    .from(suffixes)
    .orderBy(asc(suffixes.sortOrder), asc(suffixes.suffix))
    .all();

  const counts = db
    .select({
      suffixId: domains.suffixId,
      count: sql<number>`count(*)`
    })
    .from(domains)
    .where(sql`${domains.status} != 'released'`)
    .groupBy(domains.suffixId)
    .all();

  const countMap = new Map(counts.map((c) => [c.suffixId, Number(c.count)]));

  return rows.map((row) => ({
    ...row,
    visibility: row.visibility,
    domainCount: countMap.get(row.id) ?? 0
  }));
}

export async function syncSuffixesFromUpstream(): Promise<{
  imported: number;
  updated: number;
  disabled: number;
  total: number;
}> {
  const driver = getRegistryDriver();
  const upstreamList = await driver.listSuffixes();
  const db = getDb();
  const now = new Date();

  let imported = 0;
  let updated = 0;

  for (let i = 0; i < upstreamList.length; i++) {
    const item = upstreamList[i];
    const existing = db.select().from(suffixes).where(eq(suffixes.upstreamSuffixId, item.id)).get();

    if (existing) {
      db.update(suffixes)
        .set({
          suffix: item.suffix.toLowerCase(),
          suffixUnicode: item.suffixUnicode,
          source: item.source,
          visibility: item.visibility === 'private' ? 'private' : 'shared',
          minLabelLength: item.minLabelLength,
          maxLabelLength: item.maxLabelLength,
          externalNsForbidden: item.externalNsForbidden,
          dnssecAvailable: item.dnssecAvailable,
          updatedAt: now
        })
        .where(eq(suffixes.id, existing.id))
        .run();
      updated++;
    } else {
      db.insert(suffixes)
        .values({
          id: crypto.randomUUID(),
          upstreamSuffixId: item.id,
          suffix: item.suffix.toLowerCase(),
          suffixUnicode: item.suffixUnicode,
          source: item.source,
          visibility: item.visibility === 'private' ? 'private' : 'shared',
          enabled: item.enabled,
          maxPerUser: null,
          minLabelLength: item.minLabelLength,
          maxLabelLength: item.maxLabelLength,
          externalNsForbidden: item.externalNsForbidden,
          dnssecAvailable: item.dnssecAvailable,
          sortOrder: (i + 1) * 10,
          createdAt: now,
          updatedAt: now
        })
        .run();
      imported++;
    }
  }

  // Suffixes that disappeared upstream (BYOS withdrawn, private grant revoked,
  // suffix released) can no longer be registered upstream — disable them locally
  // so the panel never offers dead zones.
  const upstreamIds = new Set(upstreamList.map((item) => item.id));
  const localRows = db.select().from(suffixes).all();
  let disabled = 0;
  for (const row of localRows) {
    if (!upstreamIds.has(row.upstreamSuffixId) && row.enabled) {
      db.update(suffixes)
        .set({ enabled: false, updatedAt: now })
        .where(eq(suffixes.id, row.id))
        .run();
      disabled++;
    }
  }

  return { imported, updated, disabled, total: upstreamList.length };
}

export function upsertSuffix(input: {
  id?: string;
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode?: string;
  source?: 'official' | 'byos';
  visibility?: 'shared' | 'private';
  enabled?: boolean;
  maxPerUser?: number | null;
  minLabelLength?: number;
  maxLabelLength?: number;
  externalNsForbidden?: boolean;
  dnssecAvailable?: boolean;
  sortOrder?: number;
}): Suffix {
  const db = getDb();
  const now = new Date();

  if (input.id) {
    const existing = db.select().from(suffixes).where(eq(suffixes.id, input.id)).get();
    if (!existing) throw new ApiError('Suffix not found', 404, 'suffix_not_found');

    db.update(suffixes)
      .set({
        enabled: input.enabled ?? existing.enabled,
        maxPerUser: input.maxPerUser !== undefined ? input.maxPerUser : existing.maxPerUser,
        minLabelLength: input.minLabelLength ?? existing.minLabelLength,
        maxLabelLength: input.maxLabelLength ?? existing.maxLabelLength,
        sortOrder: input.sortOrder ?? existing.sortOrder,
        updatedAt: now
      })
      .where(eq(suffixes.id, input.id))
      .run();

    return db.select().from(suffixes).where(eq(suffixes.id, input.id)).get()!;
  }

  const id = crypto.randomUUID();
  db.insert(suffixes)
    .values({
      id,
      upstreamSuffixId: input.upstreamSuffixId,
      suffix: input.suffix.toLowerCase(),
      suffixUnicode: input.suffixUnicode || input.suffix.toLowerCase(),
      source: input.source ?? 'byos',
      visibility: input.visibility === 'private' ? 'private' : 'shared',
      enabled: input.enabled ?? true,
      maxPerUser: input.maxPerUser ?? null,
      minLabelLength: input.minLabelLength ?? 1,
      maxLabelLength: input.maxLabelLength ?? 63,
      externalNsForbidden: input.externalNsForbidden ?? false,
      dnssecAvailable: input.dnssecAvailable ?? false,
      sortOrder: input.sortOrder ?? 100,
      createdAt: now,
      updatedAt: now
    })
    .run();

  return db.select().from(suffixes).where(eq(suffixes.id, id)).get()!;
}

export function updateSuffixById(
  id: string,
  patch: { enabled?: boolean; maxPerUser?: number | null; sortOrder?: number }
): Suffix {
  const db = getDb();
  const existing = db.select().from(suffixes).where(eq(suffixes.id, id)).get();
  if (!existing) throw new ApiError('Suffix not found', 404, 'suffix_not_found');

  db.update(suffixes)
    .set({
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.maxPerUser !== undefined ? { maxPerUser: patch.maxPerUser } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date()
    })
    .where(eq(suffixes.id, id))
    .run();

  return db.select().from(suffixes).where(eq(suffixes.id, id)).get()!;
}

/**
 * Grants a suffix to a specific user as "own-suffix registration treatment":
 * the grantee can register under it as if it were their own suffix (the
 * per-suffix `maxPerUser` cap is bypassed for them), but receives NO
 * management rights — toggling, quotas and grants stay admin-only.
 * Works for ANY suffix: upstream-private ones additionally become visible,
 * shared/official ones stay public for everyone.
 */
export function grantSuffixToUser(params: {
  suffixId: string;
  userId: string;
  grantedByUserId: string;
}): SuffixGrant {
  const db = getDb();
  const suffixRow = db.select().from(suffixes).where(eq(suffixes.id, params.suffixId)).get();
  if (!suffixRow) throw new ApiError('Suffix not found', 404, 'suffix_not_found');
  const targetUser = db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!targetUser) throw new ApiError('User not found', 404, 'user_not_found');
  if (targetUser.bannedAt) {
    throw new ApiError('Cannot grant a suffix to a banned user', 400, 'user_banned');
  }

  const existing = db
    .select()
    .from(suffixGrants)
    .where(and(eq(suffixGrants.suffixId, params.suffixId), eq(suffixGrants.userId, params.userId)))
    .get();
  if (existing) return existing;

  const id = crypto.randomUUID();
  db.insert(suffixGrants)
    .values({
      id,
      suffixId: params.suffixId,
      userId: params.userId,
      grantedByUserId: params.grantedByUserId,
      createdAt: new Date()
    })
    .run();

  return db.select().from(suffixGrants).where(eq(suffixGrants.id, id)).get()!;
}

export function revokeSuffixGrant(params: { suffixId: string; userId: string }): void {
  const db = getDb();
  const result = db
    .delete(suffixGrants)
    .where(and(eq(suffixGrants.suffixId, params.suffixId), eq(suffixGrants.userId, params.userId)))
    .run();
  if (result.changes === 0) {
    throw new ApiError('Grant not found', 404, 'grant_not_found');
  }
}

export function listSuffixGrants(suffixId: string) {
  const db = getDb();
  return db
    .select({
      id: suffixGrants.id,
      suffixId: suffixGrants.suffixId,
      userId: suffixGrants.userId,
      userEmail: users.email,
      userName: users.name,
      userBanned: users.bannedAt,
      createdAt: suffixGrants.createdAt
    })
    .from(suffixGrants)
    .innerJoin(users, eq(suffixGrants.userId, users.id))
    .where(eq(suffixGrants.suffixId, suffixId))
    .orderBy(asc(suffixGrants.createdAt))
    .all();
}

export function listGrantedSuffixIdsForUser(userId: string): Set<string> {
  const db = getDb();
  const rows = db
    .select({ suffixId: suffixGrants.suffixId })
    .from(suffixGrants)
    .where(eq(suffixGrants.userId, userId))
    .all();
  return new Set(rows.map((r) => r.suffixId));
}

/**
 * Whether the user may see/register the suffix. Admins pass everything;
 * private suffixes require an explicit grant.
 */
export function canUserAccessSuffix(
  suffix: Pick<Suffix, 'id' | 'visibility'>,
  viewer: { id: string; role: string } | null | undefined
): boolean {
  if (suffix.visibility !== 'private') return true;
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  return listGrantedSuffixIdsForUser(viewer.id).has(suffix.id);
}

/**
 * "Own-suffix registration treatment": admins and explicitly granted users
 * register as if the suffix were their own — the per-suffix `maxPerUser` cap
 * does not apply to them. This grants registration privileges ONLY; suffix
 * management (enable/disable, quotas, grants) remains admin-exclusive.
 */
export function hasOwnerRegistrationTreatment(
  suffix: Pick<Suffix, 'id'>,
  viewer: { id: string; role: string } | null | undefined
): boolean {
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  return listGrantedSuffixIdsForUser(viewer.id).has(suffix.id);
}

/* ------------------------------------------------------------------ *
 * MyBlogs-compatible external API views (served under /api/domains/*)
 * ------------------------------------------------------------------ */

export interface ApiSuffixView {
  id: string;
  suffix: string;
  suffixUnicode: string;
  minLabelLength: number;
  maxLabelLength: number;
  source: 'official' | 'byos';
  visibility: 'shared' | 'private';
  dnssecAvailable: boolean;
  externalNsForbidden: boolean;
  enabled: boolean;
  /** Own-suffix treatment marker: true for admins and granted users. */
  ownedByViewer: boolean;
}

/**
 * MyBlogs-compatible suffix catalog for the given viewer (nullable for
 * anonymous). Shared suffixes are public; private ones only appear for
 * admins and explicitly granted users. `ownedByViewer: true` marks the
 * rows the viewer may register under with own-suffix treatment, so
 * downstream PfsByosDriver instances import exactly those.
 */
export function listSuffixCatalogForApi(
  viewer: { id: string; role: string } | null | undefined
): ApiSuffixView[] {
  const rows = listEnabledSuffixes().filter((s) => canUserAccessSuffix(s, viewer));
  return rows.map((s) => ({
    id: s.id,
    suffix: s.suffix,
    suffixUnicode: s.suffixUnicode,
    minLabelLength: s.minLabelLength,
    maxLabelLength: s.maxLabelLength,
    source: s.source,
    visibility: s.visibility,
    dnssecAvailable: s.dnssecAvailable,
    externalNsForbidden: s.externalNsForbidden,
    enabled: s.enabled,
    ownedByViewer: hasOwnerRegistrationTreatment(s, viewer)
  }));
}

export interface ApiByosRow {
  id: string;
  fqdn: string;
  status: 'active';
  mode: 'shared' | 'private';
  registeredCount: number;
  /** True when the row is a platform grant rather than the viewer's own BYOS. */
  grantedByPlatform: boolean;
  /** False for granted users — they can register but never manage the suffix. */
  managedByViewer: boolean;
}

function countDomainsPerSuffix(): Map<string, number> {
  const db = getDb();
  const counts = db
    .select({ suffixId: domains.suffixId, count: sql<number>`count(*)` })
    .from(domains)
    .where(sql`${domains.status} != 'released'`)
    .groupBy(domains.suffixId)
    .all();
  return new Map(counts.map((c) => [c.suffixId, Number(c.count)]));
}

/**
 * `GET /api/domains/byos` equivalent: the viewer's own-suffix rows. Granted
 * platform suffixes appear here exactly like BYOS onboarding rows so external
 * clients see them in the place a BYOS admin expects — with
 * `managedByViewer: false` making the "register yes, manage no" boundary
 * explicit. Admins see every enabled suffix as manageable.
 */
export function listByosForApi(
  viewer: { id: string; role: string } | null | undefined
): ApiByosRow[] {
  if (!viewer) return [];
  const rows = listEnabledSuffixes().filter((s) => hasOwnerRegistrationTreatment(s, viewer));
  const counts = countDomainsPerSuffix();
  const isAdmin = viewer.role === 'admin';

  return rows.map((s) => ({
    id: s.id,
    fqdn: s.suffix,
    status: 'active' as const,
    mode: s.visibility === 'private' ? ('private' as const) : ('shared' as const),
    registeredCount: counts.get(s.id) ?? 0,
    grantedByPlatform: !isAdmin,
    managedByViewer: isAdmin
  }));
}
