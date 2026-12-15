import { all, run } from '../db/connection';
import { now } from '../utils/time';
import type { Row } from '../types';

export interface ActivityEntry {
  orgId: number;
  actorId: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  detail?: string | null;
}

export function recordActivity(entry: ActivityEntry): void {
  run(
    `INSERT INTO activity_log (org_id, actor_id, action, entity_type, entity_id, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [entry.orgId, entry.actorId, entry.action, entry.entityType, entry.entityId ?? null, entry.detail ?? null, now()],
  );
}

export function listActivity(orgId: number, opts: { actorId?: number; entityType?: string; limit: number; offset: number }): Row[] {
  const where = ['l.org_id = ?'];
  const params: unknown[] = [orgId];
  if (opts.actorId) {
    where.push('l.actor_id = ?');
    params.push(opts.actorId);
  }
  if (opts.entityType) {
    where.push('l.entity_type = ?');
    params.push(opts.entityType);
  }
  params.push(opts.limit, opts.offset);
  return all(
    `SELECT l.*, u.full_name AS actor_name
       FROM activity_log l LEFT JOIN users u ON u.id = l.actor_id
      WHERE ${where.join(' AND ')}
      ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    params,
  );
}
