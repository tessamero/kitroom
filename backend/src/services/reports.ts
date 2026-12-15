import { all, get, run } from '../db/connection';
import { buildSelect, type Condition } from '../db/queryBuilder';
import { now } from '../utils/time';
import { badRequest } from '../utils/validation';
import type { AuthUser, Row } from '../types';

const ENTITIES: Record<string, { table: string; groupable: string[]; dateColumn: string; sumColumn?: string }> = {
  tickets: { table: 'tickets', groupable: ['status', 'priority', 'category'], dateColumn: 'created_at' },
  assets: { table: 'assets', groupable: ['status', 'category'], dateColumn: 'purchased_on', sumColumn: 'purchase_cost' },
};

export interface ReportDefinition {
  entity: string;
  groupBy: string;
  filters?: { status?: string[]; category?: string[]; from?: string; to?: string };
}

export function runReport(user: AuthUser, definition: ReportDefinition): { columns: string[]; rows: Row[] } {
  const entity = ENTITIES[definition.entity];
  if (!entity) throw badRequest('Unknown report entity');
  if (!entity.groupable.includes(definition.groupBy)) throw badRequest('Unsupported grouping');

  const conditions: Condition[] = [{ column: 'org_id', op: '=', value: user.orgId }];
  const filters = definition.filters ?? {};
  if (filters.status?.length) conditions.push({ column: 'status', op: 'in', value: filters.status });
  if (filters.category?.length) conditions.push({ column: 'category', op: 'in', value: filters.category });
  if (filters.from) conditions.push({ column: entity.dateColumn, op: '>=', value: filters.from });
  if (filters.to) conditions.push({ column: entity.dateColumn, op: '<=', value: filters.to });

  const columns = [definition.groupBy, 'COUNT(*) AS total'];
  if (entity.sumColumn) columns.push(`ROUND(COALESCE(SUM(${entity.sumColumn}), 0), 2) AS value`);

  const sql = buildSelect({ table: entity.table, columns, conditions, groupBy: definition.groupBy, orderBy: 'total DESC' });
  const rows = all(sql);
  return { columns: [definition.groupBy, 'total', ...(entity.sumColumn ? ['value'] : [])], rows };
}

export function summary(orgId: number): Row {
  const count = (sql: string) => get<{ n: number }>(sql, [orgId])!.n;
  return {
    assets: {
      total: count('SELECT COUNT(*) AS n FROM assets WHERE org_id = ?'),
      assigned: count("SELECT COUNT(*) AS n FROM assets WHERE org_id = ? AND status = 'assigned'"),
      in_stock: count("SELECT COUNT(*) AS n FROM assets WHERE org_id = ? AND status = 'in_stock'"),
      in_repair: count("SELECT COUNT(*) AS n FROM assets WHERE org_id = ? AND status = 'in_repair'"),
    },
    tickets: {
      open: count("SELECT COUNT(*) AS n FROM tickets WHERE org_id = ? AND status IN ('open', 'in_progress', 'waiting')"),
      urgent: count("SELECT COUNT(*) AS n FROM tickets WHERE org_id = ? AND priority = 'urgent' AND status != 'closed'"),
      closed: count("SELECT COUNT(*) AS n FROM tickets WHERE org_id = ? AND status = 'closed'"),
    },
    employees: count("SELECT COUNT(*) AS n FROM users WHERE org_id = ? AND status = 'active'"),
    documents: count('SELECT COUNT(*) AS n FROM documents WHERE org_id = ?'),
    warrantyExpiring: all(
      `SELECT id, asset_tag, name, warranty_until FROM assets
        WHERE org_id = ? AND warranty_until IS NOT NULL AND warranty_until <= date('now', '+90 day') AND status != 'retired'
        ORDER BY warranty_until LIMIT 5`,
      [orgId],
    ),
  };
}

export function listSavedReports(orgId: number): Row[] {
  return all(
    `SELECT r.id, r.name, r.definition, r.created_at, u.full_name AS created_by_name
       FROM saved_reports r JOIN users u ON u.id = r.created_by WHERE r.org_id = ? ORDER BY r.id DESC`,
    [orgId],
  ).map((row) => ({ ...row, definition: JSON.parse(row.definition) }));
}

export function getSavedReport(id: number): Row | undefined {
  const row = get('SELECT * FROM saved_reports WHERE id = ?', [id]);
  return row ? { ...row, definition: JSON.parse(row.definition) } : undefined;
}

export function saveReport(user: AuthUser, name: string, definition: ReportDefinition): Row {
  const { lastId } = run('INSERT INTO saved_reports (org_id, created_by, name, definition, created_at) VALUES (?, ?, ?, ?, ?)', [
    user.orgId,
    user.id,
    name,
    JSON.stringify(definition),
    now(),
  ]);
  return getSavedReport(lastId)!;
}

export function deleteSavedReport(id: number): void {
  run('DELETE FROM saved_reports WHERE id = ?', [id]);
}
