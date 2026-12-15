import { all, get, run } from '../db/connection';
import { now } from '../utils/time';
import type { Row } from '../types';

export function getOrganization(id: number): Row | undefined {
  return get('SELECT * FROM organizations WHERE id = ?', [id]);
}

export function getOrganizationBySlug(slug: string): Row | undefined {
  return get('SELECT * FROM organizations WHERE slug = ?', [slug]);
}

export function publicOrganization(org: Row): Row {
  const { join_code: _joinCode, ...rest } = org;
  return rest;
}

export function updateOrganization(id: number, changes: { name: string; support_email: string | null }): Row {
  run('UPDATE organizations SET name = ?, support_email = ? WHERE id = ?', [changes.name, changes.support_email, id]);
  return getOrganization(id)!;
}

export function listDepartments(orgId: number): Row[] {
  return all(
    `SELECT d.*, (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS member_count
       FROM departments d WHERE d.org_id = ? ORDER BY d.name`,
    [orgId],
  );
}

export function getDepartment(id: number): Row | undefined {
  return get('SELECT * FROM departments WHERE id = ?', [id]);
}

export function createDepartment(orgId: number, name: string, costCenter: string | null): Row {
  const { lastId } = run('INSERT INTO departments (org_id, name, cost_center, created_at) VALUES (?, ?, ?, ?)', [
    orgId,
    name,
    costCenter,
    now(),
  ]);
  return getDepartment(lastId)!;
}

export function updateDepartment(id: number, name: string, costCenter: string | null): Row {
  run('UPDATE departments SET name = ?, cost_center = ? WHERE id = ?', [name, costCenter, id]);
  return getDepartment(id)!;
}

export function deleteDepartment(id: number): void {
  run('UPDATE users SET department_id = NULL WHERE department_id = ?', [id]);
  run('DELETE FROM departments WHERE id = ?', [id]);
}
