import { getDb, runMigrations } from './index';

function main() {
  const db = getDb();
  runMigrations(db);
  console.log('[db:migrate] All SQLite migrations applied successfully.');
}

main();
