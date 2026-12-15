import { all, get, run } from '../db/connection';
import { now } from '../utils/time';
import { recordActivity } from './activity';
import { canManageOrg } from './permissions';
import type { AuthUser, Row } from '../types';

export const DOCUMENT_CATEGORIES = ['general', 'policy', 'procedure', 'contract', 'invoice'] as const;

export function listDocuments(user: AuthUser, category?: string): Row[] {
  const where = ['d.org_id = ?', "(d.visibility = 'org' OR d.owner_id = ? OR (d.visibility = 'managers' AND ? = 1))"];
  const params: unknown[] = [user.orgId, user.id, canManageOrg(user)];
  if (category) {
    where.push('d.category = ?');
    params.push(category);
  }
  return all(
    `SELECT d.*, u.full_name AS owner_name FROM documents d JOIN users u ON u.id = d.owner_id
      WHERE ${where.join(' AND ')} ORDER BY d.created_at DESC`,
    params,
  );
}

export function getDocument(id: number): Row | undefined {
  return get('SELECT d.*, u.full_name AS owner_name FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = ?', [id]);
}

export function documentsByIds(orgId: number, ids: number[]): Row[] {
  if (!ids.length) return [];
  const marks = ids.map(() => '?').join(', ');
  return all(`SELECT * FROM documents WHERE org_id = ? AND id IN (${marks})`, [orgId, ...ids]);
}

export function createDocument(
  user: AuthUser,
  input: { title: string; category: string; visibility: string; fileName: string; storedName: string; mimeType: string; size: number },
): Row {
  const { lastId } = run(
    `INSERT INTO documents (org_id, owner_id, title, file_name, stored_name, mime_type, size_bytes, visibility, category, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.orgId, user.id, input.title, input.fileName, input.storedName, input.mimeType, input.size, input.visibility, input.category, now()],
  );
  recordActivity({ orgId: user.orgId, actorId: user.id, action: 'document.uploaded', entityType: 'document', entityId: lastId, detail: input.title });
  return getDocument(lastId)!;
}

export function updateDocument(user: AuthUser, id: number, changes: { title: string; visibility: string; category: string }): Row {
  run('UPDATE documents SET title = ?, visibility = ?, category = ? WHERE id = ?', [
    changes.title,
    changes.visibility,
    changes.category,
    id,
  ]);
  recordActivity({ orgId: user.orgId, actorId: user.id, action: 'document.updated', entityType: 'document', entityId: id });
  return getDocument(id)!;
}

export function deleteDocument(user: AuthUser, document: Row): void {
  run('DELETE FROM documents WHERE id = ?', [document.id]);
  recordActivity({ orgId: user.orgId, actorId: user.id, action: 'document.deleted', entityType: 'document', entityId: document.id, detail: document.title });
}
