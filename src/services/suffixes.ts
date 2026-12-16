import crypto from 'node:crypto';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains, suffixes, type Suffix } from '@/db/schema';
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
    domainCount: countMap.get(row.id) ?? 0
  }));
}

export async function syncSuffixesFromUpstream(): Promise<{
  imported: number;
  updated: number;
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
    const existing = db
      .select()
      .from(suffixes)
      .where(eq(suffixes.upstreamSuffixId, item.id))
      .get();

    if (existing) {
      db.update(suffixes)
        .set({
          suffix: item.suffix.toLowerCase(),
          suffixUnicode: item.suffixUnicode,
          source: item.source,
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

  return { imported, updated, total: upstreamList.length };
}

export function upsertSuffix(input: {
  id?: string;
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode?: string;
  source?: 'official' | 'byos';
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
