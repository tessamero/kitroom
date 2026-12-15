import { all, get, run } from '../db/connection';
import { encryptField } from '../utils/fieldCrypto';
import { log } from '../utils/logger';
import { now } from '../utils/time';
import { recordActivity } from './activity';
import type { AuthUser, Row } from '../types';

export const ASSET_STATUSES = ['in_stock', 'assigned', 'in_repair', 'retired'] as const;
export const ASSET_CATEGORIES = ['laptop', 'desktop', 'monitor', 'phone', 'tablet', 'peripheral', 'network', 'software'] as const;

export interface AssetFilter {
  orgId: number;
  status?: string;
  category?: string;
  assignedTo?: number;
  q?: string;
  sort?: string;
  dir?: string;
  limit: number;
  offset: number;
}

export function listAssets(filter: AssetFilter): { items: Row[]; total: number } {
  const where = ['a.org_id = ?'];
  const params: unknown[] = [filter.orgId];
  if (filter.status) {
    where.push('a.status = ?');
    params.push(filter.status);
  }
  if (filter.category) {
    where.push('a.category = ?');
    params.push(filter.category);
  }
  if (filter.assignedTo) {
    where.push('a.assigned_to = ?');
    params.push(filter.assignedTo);
  }
  if (filter.q) {
    where.push('(a.name LIKE ? OR a.asset_tag LIKE ? OR a.serial_number LIKE ?)');
    const like = `%${filter.q}%`;
    params.push(like, like, like);
  }
  const sort = filter.sort || 'asset_tag';
  const direction = filter.dir === 'desc' ? 'DESC' : 'ASC';
  const total = get<{ n: number }>(`SELECT COUNT(*) AS n FROM assets a WHERE ${where.join(' AND ')}`, params)!.n;
  const items = all(
    `SELECT a.id, a.org_id, a.asset_tag, a.name, a.category, a.serial_number, a.status, a.purchase_cost,
            a.purchased_on, a.warranty_until, a.assigned_to, a.updated_at, u.full_name AS assignee_name
       FROM assets a LEFT JOIN users u ON u.id = a.assigned_to
      WHERE ${where.join(' AND ')}
      ORDER BY a.${sort} ${direction}
      LIMIT ? OFFSET ?`,
    [...params, filter.limit, filter.offset],
  );
  return { items, total };
}

export function getAsset(id: number): Row | undefined {
  return get(
    `SELECT a.*, u.full_name AS assignee_name
       FROM assets a LEFT JOIN users u ON u.id = a.assigned_to WHERE a.id = ?`,
    [id],
  );
}

export interface AssetInput {
  asset_tag: string;
  name: string;
  category: string;
  serial_number: string | null;
  purchase_cost: number | null;
  purchased_on: string | null;
  warranty_until: string | null;
  license_key: string | null;
  notes: string | null;
}

export function createAsset(actor: AuthUser, input: AssetInput): Row {
  const timestamp = now();
  const { lastId } = run(
    `INSERT INTO assets (org_id, asset_tag, name, category, serial_number, status, purchase_cost, purchased_on,
                         warranty_until, license_key, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'in_stock', ?, ?, ?, ?, ?, ?, ?)`,
    [
      actor.orgId,
      input.asset_tag,
      input.name,
      input.category,
      input.serial_number,
      input.purchase_cost,
      input.purchased_on,
      input.warranty_until,
      encryptField(input.license_key),
      input.notes,
      timestamp,
      timestamp,
    ],
  );
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'asset.created', entityType: 'asset', entityId: lastId, detail: input.asset_tag });
  return getAsset(lastId)!;
}

export function updateAsset(actor: AuthUser, id: number, input: AssetInput & { status: string }): Row {
  run(
    `UPDATE assets SET asset_tag = ?, name = ?, category = ?, serial_number = ?, status = ?, purchase_cost = ?,
                       purchased_on = ?, warranty_until = ?, license_key = ?, notes = ?, updated_at = ?
      WHERE id = ?`,
    [
      input.asset_tag,
      input.name,
      input.category,
      input.serial_number,
      input.status,
      input.purchase_cost,
      input.purchased_on,
      input.warranty_until,
      encryptField(input.license_key),
      input.notes,
      now(),
      id,
    ],
  );
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'asset.updated', entityType: 'asset', entityId: id });
  return getAsset(id)!;
}

export function deleteAsset(actor: AuthUser, asset: Row): void {
  run('DELETE FROM asset_assignments WHERE asset_id = ?', [asset.id]);
  run('UPDATE tickets SET asset_id = NULL WHERE asset_id = ?', [asset.id]);
  run('DELETE FROM assets WHERE id = ?', [asset.id]);
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'asset.deleted', entityType: 'asset', entityId: asset.id, detail: asset.asset_tag });
}

export function assignAsset(actor: AuthUser, asset: Row, userId: number, note: string | null): Row {
  const timestamp = now();
  run('UPDATE asset_assignments SET returned_at = ? WHERE asset_id = ? AND returned_at IS NULL', [timestamp, asset.id]);
  run(
    'INSERT INTO asset_assignments (asset_id, user_id, assigned_by, assigned_at, condition_note) VALUES (?, ?, ?, ?, ?)',
    [asset.id, userId, actor.id, timestamp, note],
  );
  run("UPDATE assets SET status = 'assigned', assigned_to = ?, updated_at = ? WHERE id = ?", [userId, timestamp, asset.id]);
  recordActivity({
    orgId: actor.orgId,
    actorId: actor.id,
    action: 'asset.assigned',
    entityType: 'asset',
    entityId: asset.id,
    detail: `Assigned to user ${userId}`,
  });
  return getAsset(asset.id)!;
}

export function returnAsset(actor: AuthUser, asset: Row, note: string | null): Row {
  try {
    const timestamp = now();
    run("UPDATE assets SET status = 'in_stock', assigned_to = NULL, updated_at = ? WHERE id = ?", [timestamp, asset.id]);
    const open = get<{ id: number }>(
      'SELECT id FROM asset_assignments WHERE asset_id = ? AND returned_at IS NULL ORDER BY id DESC',
      [asset.id],
    );
    run('UPDATE asset_assignments SET returned_at = ?, condition_note = COALESCE(?, condition_note) WHERE id = ?', [
      timestamp,
      note,
      open!.id,
    ]);
    recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'asset.returned', entityType: 'asset', entityId: asset.id });
  } catch (err) {
    log.error(`Could not complete return for asset ${asset.id}`, err);
  }
  return getAsset(asset.id)!;
}

export function assignmentHistory(assetId: number): Row[] {
  return all(
    `SELECT h.*, u.full_name AS user_name, b.full_name AS assigned_by_name
       FROM asset_assignments h
       JOIN users u ON u.id = h.user_id
       JOIN users b ON b.id = h.assigned_by
      WHERE h.asset_id = ? ORDER BY h.id DESC`,
    [assetId],
  );
}

export function assetsForUser(userId: number): Row[] {
  return all('SELECT id, asset_tag, name, category, status FROM assets WHERE assigned_to = ? ORDER BY asset_tag', [userId]);
}
