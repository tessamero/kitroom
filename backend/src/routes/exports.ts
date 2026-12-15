import { Router } from 'express';
import { all } from '../db/connection';
import { getOrganizationBySlug } from '../services/organizations';
import { toCsv } from '../utils/csv';
import { notFound, requireString } from '../utils/validation';

const router = Router();

function sendCsv(res: any, fileName: string, rows: Record<string, unknown>[]): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(toCsv(rows));
}

router.get('/assets.csv', (req, res) => {
  const org = getOrganizationBySlug(requireString(req.query.org, 'org', { max: 80 }));
  if (!org) throw notFound('Organization');
  const rows = all(
    `SELECT a.asset_tag, a.name, a.category, a.serial_number, a.status, a.purchase_cost, a.purchased_on,
            a.warranty_until, u.email AS assigned_to
       FROM assets a LEFT JOIN users u ON u.id = a.assigned_to WHERE a.org_id = ? ORDER BY a.asset_tag`,
    [org.id],
  );
  sendCsv(res, `${org.slug}-assets.csv`, rows);
});

router.get('/activity.csv', (req, res) => {
  const org = getOrganizationBySlug(requireString(req.query.org, 'org', { max: 80 }));
  if (!org) throw notFound('Organization');
  const rows = all(
    `SELECT l.created_at, u.email AS actor, l.action, l.entity_type, l.entity_id, l.detail
       FROM activity_log l LEFT JOIN users u ON u.id = l.actor_id WHERE l.org_id = ? ORDER BY l.id DESC LIMIT 5000`,
    [org.id],
  );
  sendCsv(res, `${org.slug}-activity.csv`, rows);
});

export default router;
