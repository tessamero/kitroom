import { all, get, run, tableColumns } from '../db/connection';
import { hashPassword } from '../utils/passwords';
import { now } from '../utils/time';
import type { AuthUser, Row } from '../types';

const PROTECTED_COLUMNS = ['id', 'password_hash', 'created_at'];

export function findUserById(id: number): Row | undefined {
  return get('SELECT * FROM users WHERE id = ?', [id]);
}

export function findUserByEmail(email: string): Row | undefined {
  return get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
}

export function toAuthUser(row: Row): AuthUser {
  return {
    id: row.id,
    orgId: row.org_id,
    departmentId: row.department_id ?? null,
    role: row.role,
    email: row.email,
    fullName: row.full_name,
  };
}

export function publicUser(row: Row): Row {
  const { password_hash: _hash, reset_code: _code, reset_requested_at: _requested, ...rest } = row;
  return rest;
}

export function listUsers(orgId: number, opts: { departmentId?: number | null; status?: string | null } = {}): Row[] {
  const where = ['u.org_id = ?'];
  const params: unknown[] = [orgId];
  if (opts.departmentId) {
    where.push('u.department_id = ?');
    params.push(opts.departmentId);
  }
  if (opts.status) {
    where.push('u.status = ?');
    params.push(opts.status);
  }
  return all(
    `SELECT u.*, d.name AS department_name,
            (SELECT COUNT(*) FROM assets a WHERE a.assigned_to = u.id) AS asset_count
       FROM users u LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${where.join(' AND ')}
      ORDER BY u.full_name`,
    params,
  );
}

export interface NewUser {
  orgId: number;
  departmentId?: number | null;
  email: string;
  fullName: string;
  password: string;
  role?: string;
  title?: string | null;
  phone?: string | null;
  location?: string | null;
}

export function createUser(input: NewUser): Row {
  const { lastId } = run(
    `INSERT INTO users (org_id, department_id, email, full_name, password_hash, role, title, phone, location, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.orgId,
      input.departmentId ?? null,
      input.email.toLowerCase(),
      input.fullName,
      hashPassword(input.password),
      input.role || 'employee',
      input.title ?? null,
      input.phone ?? null,
      input.location ?? null,
      now(),
    ],
  );
  run('INSERT INTO notification_preferences (user_id, settings, updated_at) VALUES (?, ?, ?)', [
    lastId,
    JSON.stringify({ email: { ticketUpdates: true, assetReminders: true }, digest: 'weekly' }),
    now(),
  ]);
  return findUserById(lastId)!;
}

export function updateUser(id: number, changes: Record<string, unknown>): Row {
  const columns = tableColumns('users');
  const fields = Object.keys(changes).filter((key) => columns.includes(key) && !PROTECTED_COLUMNS.includes(key));
  if (fields.length) {
    const assignments = fields.map((field) => `${field} = ?`).join(', ');
    run(`UPDATE users SET ${assignments} WHERE id = ?`, [...fields.map((field) => changes[field]), id]);
  }
  return findUserById(id)!;
}

export function setPassword(id: number, password: string): void {
  run('UPDATE users SET password_hash = ?, reset_code = NULL, reset_requested_at = NULL WHERE id = ?', [
    hashPassword(password),
    id,
  ]);
}

export function setStatus(id: number, status: 'active' | 'inactive'): void {
  run('UPDATE users SET status = ? WHERE id = ?', [status, id]);
}

export function setRole(id: number, role: string): void {
  run('UPDATE users SET role = ? WHERE id = ?', [role, id]);
}

export function touchLogin(id: number): void {
  run('UPDATE users SET last_login_at = ? WHERE id = ?', [now(), id]);
}
