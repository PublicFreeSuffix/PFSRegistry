import { getCloudflareContext } from '@opennextjs/cloudflare';
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from './schema';

export type AppDb = DrizzleD1Database<typeof schema>;

const globalForDb = globalThis as unknown as {
  __pfsRegistryTestDb?: AppDb;
  __pfsRegistryTestCleanup?: () => void;
};

/**
 * Reads a runtime secret/variable from Cloudflare Workers `env` first,
 * falling back to `process.env` (for local dev and Vitest).
 */
export function getRuntimeEnv(key: string): string | undefined {
  try {
    const ctx = getCloudflareContext();
    const envMap = ctx.env as unknown as Record<string, unknown>;
    const val = envMap?.[key];
    if (typeof val === 'string' && val.length > 0) return val;
  } catch {
    // Outside Cloudflare request context (e.g. Vitest or build time)
  }
  const procVal = process.env[key];
  return typeof procVal === 'string' && procVal.length > 0 ? procVal : undefined;
}

/**
 * Returns the Drizzle ORM instance bound to Cloudflare D1 (`env.DB`),
 * or the injected test D1 instance during Vitest runs.
 */
export function getDb(): AppDb {
  if (globalForDb.__pfsRegistryTestDb) {
    return globalForDb.__pfsRegistryTestDb;
  }
  const { env } = getCloudflareContext();
  const d1 = (env as unknown as { DB?: D1Database }).DB;
  if (!d1) {
    throw new Error(
      'Cloudflare D1 binding "DB" is not configured. Check wrangler.jsonc d1_databases.'
    );
  }
  return drizzle(d1, { schema });
}

/**
 * Injects an isolated D1-compatible Drizzle instance for Vitest tests.
 */
export function setTestDb(db: AppDb, cleanup?: () => void): void {
  globalForDb.__pfsRegistryTestDb = db;
  globalForDb.__pfsRegistryTestCleanup = cleanup;
}

export function resetDbForTests(): void {
  try {
    globalForDb.__pfsRegistryTestCleanup?.();
  } catch {
    // ignore
  }
  globalForDb.__pfsRegistryTestCleanup = undefined;
  globalForDb.__pfsRegistryTestDb = undefined;
}
