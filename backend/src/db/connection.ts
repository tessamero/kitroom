import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config';
import type { Row } from '../types';

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!db) {
    if (config.dbFile !== ':memory:') {
      fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
    }
    db = new DatabaseSync(config.dbFile);
    db.exec('PRAGMA foreign_keys = ON');
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

function bind(params: unknown[]): any[] {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });
}

export function all<T = Row>(sql: string, params: unknown[] = []): T[] {
  return getDb().prepare(sql).all(...bind(params)) as T[];
}

export function get<T = Row>(sql: string, params: unknown[] = []): T | undefined {
  return getDb().prepare(sql).get(...bind(params)) as T | undefined;
}

export function run(sql: string, params: unknown[] = []): { changes: number; lastId: number } {
  const result = getDb().prepare(sql).run(...bind(params));
  return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
}

export function transaction<T>(work: () => T): T {
  const conn = getDb();
  conn.exec('BEGIN');
  try {
    const result = work();
    conn.exec('COMMIT');
    return result;
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  }
}

export function tableColumns(table: string): string[] {
  if (!/^[a-z_]+$/.test(table)) throw new Error('Invalid table name');
  return all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name);
}
