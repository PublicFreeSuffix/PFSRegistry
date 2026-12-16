import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema';

export type AppDb = BetterSQLite3Database<typeof schema>;

const globalForDb = globalThis as unknown as {
  __pfsRegistrySqlite?: Database.Database;
  __pfsRegistryDb?: AppDb;
  __pfsRegistryMigrated?: boolean;
};

function resolveDbPath(): string {
  const configured = process.env.DATABASE_URL || './data/pfs-registry.db';
  if (configured === ':memory:') return ':memory:';
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return resolved;
}

export function getSqlite(): Database.Database {
  if (!globalForDb.__pfsRegistrySqlite) {
    const dbPath = resolveDbPath();
    const sqlite = new Database(dbPath);
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 5000');
    globalForDb.__pfsRegistrySqlite = sqlite;
  }
  return globalForDb.__pfsRegistrySqlite;
}

export function runMigrations(dbInstance?: AppDb): void {
  const targetDb = dbInstance ?? drizzle(getSqlite(), { schema });
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  if (fs.existsSync(migrationsFolder)) {
    migrate(targetDb, { migrationsFolder });
  }
}

export function getDb(): AppDb {
  if (!globalForDb.__pfsRegistryDb) {
    const sqlite = getSqlite();
    const db = drizzle(sqlite, { schema });
    if (!globalForDb.__pfsRegistryMigrated) {
      runMigrations(db);
      globalForDb.__pfsRegistryMigrated = true;
    }
    globalForDb.__pfsRegistryDb = db;
  }
  return globalForDb.__pfsRegistryDb;
}

/**
 * Allows tests to inject an isolated in-memory database instance.
 */
export function setTestDb(sqlite: Database.Database, db: AppDb): void {
  globalForDb.__pfsRegistrySqlite = sqlite;
  globalForDb.__pfsRegistryDb = db;
  globalForDb.__pfsRegistryMigrated = true;
}

export function resetDbForTests(): void {
  if (globalForDb.__pfsRegistrySqlite) {
    try {
      globalForDb.__pfsRegistrySqlite.close();
    } catch {
      // ignore
    }
  }
  globalForDb.__pfsRegistrySqlite = undefined;
  globalForDb.__pfsRegistryDb = undefined;
  globalForDb.__pfsRegistryMigrated = false;
}
