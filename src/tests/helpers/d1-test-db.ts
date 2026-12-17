import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '@/db/schema';
import { setTestDb, type AppDb } from '@/db';

function normalizeParam(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

/**
 * Faithful in-memory D1Database shim backed by `better-sqlite3` so every Vitest test
 * runs through the exact `drizzle-orm/d1` driver used on Cloudflare Workers.
 */
export function createSqliteD1Shim(sqlite: Database.Database): D1Database {
  const makePrepared = (query: string, boundParams: unknown[] = []): D1PreparedStatement => {
    const stmt: D1PreparedStatement = {
      bind(...values: unknown[]) {
        return makePrepared(query, values.map(normalizeParam));
      },
      async first<T = unknown>(colName?: string): Promise<T | null> {
        const prepared = sqlite.prepare(query);
        const row = (boundParams.length > 0 ? prepared.get(...boundParams) : prepared.get()) as
          | Record<string, unknown>
          | undefined;
        if (!row) return null;
        if (colName !== undefined) return (row[colName] as T) ?? null;
        return row as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = sqlite.prepare(query);
        if (prepared.reader) {
          const rows = (
            boundParams.length > 0 ? prepared.all(...boundParams) : prepared.all()
          ) as T[];
          return {
            results: rows,
            success: true,
            meta: {
              duration: 0,
              size_after: 0,
              rows_read: rows.length,
              rows_written: 0,
              last_row_id: 0,
              changed_db: false,
              changes: 0
            }
          };
        }
        const info = boundParams.length > 0 ? prepared.run(...boundParams) : prepared.run();
        return {
          results: [],
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: 0,
            rows_written: info.changes,
            last_row_id: Number(info.lastInsertRowid ?? 0),
            changed_db: info.changes > 0,
            changes: info.changes
          }
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = sqlite.prepare(query);
        if (prepared.reader) {
          const rows = (
            boundParams.length > 0 ? prepared.all(...boundParams) : prepared.all()
          ) as T[];
          return {
            results: rows,
            success: true,
            meta: {
              duration: 0,
              size_after: 0,
              rows_read: rows.length,
              rows_written: 0,
              last_row_id: 0,
              changed_db: false,
              changes: 0
            }
          };
        }
        const info = boundParams.length > 0 ? prepared.run(...boundParams) : prepared.run();
        return {
          results: [],
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: 0,
            rows_written: info.changes,
            last_row_id: Number(info.lastInsertRowid ?? 0),
            changed_db: info.changes > 0,
            changes: info.changes
          }
        };
      },
      async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
        const prepared = sqlite.prepare(query).raw(true);
        const rows = (
          boundParams.length > 0 ? prepared.all(...boundParams) : prepared.all()
        ) as unknown[][];
        if (options?.columnNames) {
          const cols = prepared.columns().map((c) => c.name);
          return [cols, ...rows] as unknown as T[];
        }
        return rows as unknown as T[];
      }
    } as D1PreparedStatement;
    return stmt;
  };

  return {
    prepare(query: string) {
      return makePrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const s of statements) {
        results.push(await s.all<T>());
      }
      return results;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      throw new Error('withSession not implemented in test shim');
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    }
  } as unknown as D1Database;
}

export function applyMigrationsToSqlite(sqlite: Database.Database): void {
  const dir = path.resolve(process.cwd(), 'drizzle');
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const stmt of sqlText.split('--> statement-breakpoint')) {
      const trimmed = stmt.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
}

export function setupTestD1Db(): { sqlite: Database.Database; db: AppDb } {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  applyMigrationsToSqlite(sqlite);
  const d1 = createSqliteD1Shim(sqlite);
  const db = drizzle(d1, { schema });
  setTestDb(db, () => sqlite.close());
  return { sqlite, db };
}
