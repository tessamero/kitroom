import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { all, getDb, run, transaction } from './connection';

export function runMigrations(): string[] {
  const conn = getDb();
  conn.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)',
  );
  const applied = new Set(all<{ name: string }>('SELECT name FROM schema_migrations').map((r) => r.name));
  const files = fs
    .readdirSync(config.migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(config.migrationsDir, file), 'utf8');
    transaction(() => {
      conn.exec(sql);
      run('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)', [file, new Date().toISOString()]);
    });
    newlyApplied.push(file);
  }
  return newlyApplied;
}

if (require.main === module) {
  const applied = runMigrations();
  console.log(applied.length ? `Applied migrations: ${applied.join(', ')}` : 'Database is up to date.');
}
