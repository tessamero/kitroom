import { all } from '../db/connection';
import type { AuthUser, Row } from '../types';

export interface SearchHit {
  type: 'asset' | 'ticket' | 'employee' | 'document';
  id: number;
  title: string;
  subtitle: string;
}

export function searchAll(user: AuthUser, term: string, types: string[]): SearchHit[] {
  const hits: SearchHit[] = [];
  const orgId = user.orgId;

  if (types.includes('asset')) {
    const rows = all<Row>(
      `SELECT id, asset_tag, name, status FROM assets
        WHERE org_id = ${orgId}
          AND (name LIKE '%${term}%' OR asset_tag LIKE '%${term}%' OR serial_number LIKE '%${term}%')
        ORDER BY name LIMIT 25`,
    );
    for (const row of rows) hits.push({ type: 'asset', id: row.id, title: row.name, subtitle: `${row.asset_tag} / ${row.status}` });
  }

  if (types.includes('ticket')) {
    const rows = all<Row>(
      `SELECT id, subject, status, priority FROM tickets
        WHERE org_id = ${orgId} AND (subject LIKE '%${term}%' OR description LIKE '%${term}%')
        ORDER BY updated_at DESC LIMIT 25`,
    );
    for (const row of rows) hits.push({ type: 'ticket', id: row.id, title: row.subject, subtitle: `${row.status} / ${row.priority}` });
  }

  if (types.includes('employee')) {
    const like = `%${term}%`;
    const rows = all<Row>(
      `SELECT id, full_name, email, title FROM users
        WHERE org_id = ? AND (full_name LIKE ? OR email LIKE ?) ORDER BY full_name LIMIT 25`,
      [orgId, like, like],
    );
    for (const row of rows) hits.push({ type: 'employee', id: row.id, title: row.full_name, subtitle: row.title || row.email });
  }

  if (types.includes('document')) {
    const like = `%${term}%`;
    const rows = all<Row>(
      `SELECT id, title, category FROM documents
        WHERE org_id = ? AND visibility = 'org' AND (title LIKE ? OR file_name LIKE ?) ORDER BY title LIMIT 25`,
      [orgId, like, like],
    );
    for (const row of rows) hits.push({ type: 'document', id: row.id, title: row.title, subtitle: row.category });
  }

  return hits;
}
