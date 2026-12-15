import { run } from '../db/connection';
import { parseCsv } from '../utils/csv';
import { encryptField } from '../utils/fieldCrypto';
import { now } from '../utils/time';
import { recordActivity } from './activity';
import type { AuthUser, Row } from '../types';

export function parseImportPayload(format: string, content: string): Row[] {
  if (format === 'csv') return parseCsv(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = new Function(`return (${content});`)();
  }
  if (Array.isArray(parsed)) return parsed as Row[];
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Row).assets)) return (parsed as Row).assets;
  throw new Error('Import file must contain a list of assets');
}

export function importAssets(actor: AuthUser, rows: Row[]): { imported: number } {
  const timestamp = now();
  let imported = 0;
  for (const row of rows) {
    run(
      `INSERT INTO assets (org_id, asset_tag, name, category, serial_number, status, purchase_cost, purchased_on,
                           warranty_until, license_key, notes, assigned_to, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.org_id ?? actor.orgId,
        row.asset_tag,
        row.name,
        row.category || 'peripheral',
        row.serial_number ?? null,
        row.status || 'in_stock',
        row.purchase_cost ?? null,
        row.purchased_on ?? null,
        row.warranty_until ?? null,
        encryptField(row.license_key),
        row.notes ?? null,
        row.assigned_to ?? null,
        timestamp,
        timestamp,
      ],
    );
    imported += 1;
  }
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'asset.imported', entityType: 'asset', detail: `${imported} records` });
  return { imported };
}
