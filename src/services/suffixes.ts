import crypto from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains, suffixGrants, suffixes, users, type Suffix, type SuffixGrant } from '@/db/schema';
import { getRegistryDriver } from '@/core/drivers/registry';
import { ApiError } from '@/core/auth/guards';

export async function listEnabledSuffixes(): Promise<Suffix[]> {
  const db = getDb();
  return db
    .select()
    .from(suffixes)
    .where(eq(suffixes.enabled, true))
    .orderBy(asc(suffixes.sortOrder), asc(suffixes.suffix))
    .all();
}

export async function listAllSuffixesWithCounts() {
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db.select().from(suffixes).orderBy(asc(suffixes.sortOrder), asc(suffixes.suffix)).all(),
    db
      .select({
        suffixId: domains.suffixId,
        count: sql<number>`count(*)`
      })
      .from(domains)
      .where(sql`${domains.status} != 'released'`)
      .groupBy(domains.suffixId)
      .all()
  ]);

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
  const driver = await getRegistryDriver();
  const upstreamList = await driver.listSuffixes();
  const db = getDb();
  const now = new Date();

  let imported = 0;
  let updated = 0;

  for (let i = 0; i < upstreamList.length; i++) {
    const item = upstreamList[i];
    const existing = await db
      .select()
      .from(suffixes)
      .where(eq(suffixes.upstreamSuffixId, item.id))
      .get();

    if (existing) {
      await db
        .update(suffixes)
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
      await db
        .insert(suffixes)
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

  const upstreamIds = new Set(upstreamList.map((item) => item.id));
  const localRows = await db.select().from(suffixes).all();
  let disabled = 0;
  for (const row of localRows) {
    if (!upstreamIds.has(row.upstreamSuffixId) && row.enabled) {
      await db
        .update(suffixes)
        .set({ enabled: false, updatedAt: now })
        .where(eq(suffixes.id, row.id))
        .run();
      disabled++;
    }
  }

  return { imported, updated, disabled, total: upstreamList.length };
}

export async function upsertSuffix(input: {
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
}): Promise<Suffix> {
  const db = getDb();
  const now = new Date();

  if (input.id) {
    const existing = await db.select().from(suffixes).where(eq(suffixes.id, input.id)).get();
    if (!existing) throw new ApiError('Suffix not found', 404, 'suffix_not_found');

    await db
      .update(suffixes)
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

    return (await db.select().from(suffixes).where(eq(suffixes.id, input.id)).get())!;
  }

  const id = crypto.randomUUID();
  await db
    .insert(suffixes)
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

  return (await db.select().from(suffixes).where(eq(suffixes.id, id)).get())!;
}

export async function updateSuffixById(
  id: string,
  patch: { enabled?: boolean; maxPerUser?: number | null; sortOrder?: number }
): Promise<Suffix> {
  const db = getDb();
  const existing = await db.select().from(suffixes).where(eq(suffixes.id, id)).get();
  if (!existing) throw new ApiError('Suffix not found', 404, 'suffix_not_found');

  await db
    .update(suffixes)
    .set({
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.maxPerUser !== undefined ? { maxPerUser: patch.maxPerUser } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date()
    })
    .where(eq(suffixes.id, id))
    .run();

  return (await db.select().from(suffixes).where(eq(suffixes.id, id)).get())!;
}

export async function grantSuffixToUser(params: {
  suffixId: string;
  userId: string;
  grantedByUserId: string;
}): Promise<SuffixGrant> {
  const db = getDb();
  const suffixRow = await db.select().from(suffixes).where(eq(suffixes.id, params.suffixId)).get();
  if (!suffixRow) throw new ApiError('Suffix not found', 404, 'suffix_not_found');
  const targetUser = await db.select().from(users).where(eq(users.id, params.userId)).get();
  if (!targetUser) throw new ApiError('User not found', 404, 'user_not_found');
  if (targetUser.bannedAt) {
    throw new ApiError('Cannot grant a suffix to a banned user', 400, 'user_banned');
  }

  const existing = await db
    .select()
    .from(suffixGrants)
    .where(and(eq(suffixGrants.suffixId, params.suffixId), eq(suffixGrants.userId, params.userId)))
    .get();
  if (existing) return existing;

  const id = crypto.randomUUID();
  await db
    .insert(suffixGrants)
    .values({
      id,
      suffixId: params.suffixId,
      userId: params.userId,
      grantedByUserId: params.grantedByUserId,
      createdAt: new Date()
    })
    .run();

  return (await db.select().from(suffixGrants).where(eq(suffixGrants.id, id)).get())!;
}

export async function revokeSuffixGrant(params: {
  suffixId: string;
  userId: string;
}): Promise<void> {
  const db = getDb();
  const result = await db
    .delete(suffixGrants)
    .where(and(eq(suffixGrants.suffixId, params.suffixId), eq(suffixGrants.userId, params.userId)))
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    throw new ApiError('Grant not found', 404, 'grant_not_found');
  }
}

export async function listSuffixGrants(suffixId: string) {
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

export async function listGrantedSuffixIdsForUser(userId: string): Promise<Set<string>> {
  const db = getDb();
  const rows = await db
    .select({ suffixId: suffixGrants.suffixId })
    .from(suffixGrants)
    .where(eq(suffixGrants.userId, userId))
    .all();
  return new Set(rows.map((r) => r.suffixId));
}

export async function canUserAccessSuffix(
  suffix: Pick<Suffix, 'id' | 'visibility'>,
  viewer: { id: string; role: string } | null | undefined
): Promise<boolean> {
  if (suffix.visibility !== 'private') return true;
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  return (await listGrantedSuffixIdsForUser(viewer.id)).has(suffix.id);
}

export async function hasOwnerRegistrationTreatment(
  suffix: Pick<Suffix, 'id'>,
  viewer: { id: string; role: string } | null | undefined
): Promise<boolean> {
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  return (await listGrantedSuffixIdsForUser(viewer.id)).has(suffix.id);
}
