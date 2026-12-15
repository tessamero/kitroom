import { Router, type Request } from 'express';
import { authenticate, requireManager } from '../middleware/auth';
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  type AssetInput,
  assignAsset,
  assignmentHistory,
  createAsset,
  deleteAsset,
  getAsset,
  listAssets,
  returnAsset,
  updateAsset,
} from '../services/assets';
import { importAssets, parseImportPayload } from '../services/importer';
import { canManageOrg, sameOrg } from '../services/permissions';
import { findUserById } from '../services/users';
import { decryptField } from '../utils/fieldCrypto';
import {
  badRequest,
  clampInt,
  notFound,
  optionalDate,
  optionalNumber,
  optionalString,
  requireId,
  requireOneOf,
  requireString,
} from '../utils/validation';
import type { Row } from '../types';

const router = Router();
router.use(authenticate);

function readAssetInput(body: Row): AssetInput {
  return {
    asset_tag: requireString(body.asset_tag, 'asset_tag', { min: 3, max: 40 }),
    name: requireString(body.name, 'name', { min: 2, max: 120 }),
    category: requireOneOf(body.category, 'category', ASSET_CATEGORIES),
    serial_number: optionalString(body.serial_number, 'serial_number', 80),
    purchase_cost: optionalNumber(body.purchase_cost, 'purchase_cost', 0, 1_000_000),
    purchased_on: optionalDate(body.purchased_on, 'purchased_on'),
    warranty_until: optionalDate(body.warranty_until, 'warranty_until'),
    license_key: optionalString(body.license_key, 'license_key', 200),
    notes: optionalString(body.notes, 'notes', 2000),
  };
}

function loadAsset(req: Request): Row {
  const asset = getAsset(requireId(req.params.id));
  if (!asset || !sameOrg(req.user!, asset)) throw notFound('Asset');
  return asset;
}

function presentAsset(req: Request, asset: Row): Row {
  const { license_key: stored, ...rest } = asset;
  return canManageOrg(req.user!) ? { ...rest, license_key: decryptField(stored) } : rest;
}

router.get('/', (req, res) => {
  const orgId = req.query.orgId ? Number(req.query.orgId) : req.user!.orgId;
  const result = listAssets({
    orgId,
    status: req.query.status ? String(req.query.status) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    assignedTo: req.query.assignedTo ? Number(req.query.assignedTo) : undefined,
    q: req.query.q ? String(req.query.q) : undefined,
    sort: req.query.sort ? String(req.query.sort) : undefined,
    dir: req.query.dir ? String(req.query.dir) : undefined,
    limit: clampInt(req.query.limit, 50, 1, 200),
    offset: clampInt(req.query.offset, 0, 0, 1_000_000),
  });
  res.json(result);
});

router.post('/', requireManager, (req, res) => {
  const asset = createAsset(req.user!, readAssetInput(req.body));
  res.status(201).json({ asset: presentAsset(req, asset) });
});

router.post('/import', requireManager, (req, res) => {
  const format = String(req.body.format || 'json');
  const content = requireString(req.body.content, 'content', { max: 5_000_000 });
  const rows = parseImportPayload(format, content);
  res.status(201).json(importAssets(req.user!, rows));
});

router.get('/:id', (req, res) => {
  const asset = loadAsset(req);
  res.json({ asset: presentAsset(req, asset), history: assignmentHistory(asset.id) });
});

router.put('/:id', requireManager, (req, res) => {
  const existing = loadAsset(req);
  const status = requireOneOf(req.body.status ?? existing.status, 'status', ASSET_STATUSES);
  const asset = updateAsset(req.user!, existing.id, { ...readAssetInput(req.body), status });
  res.json({ asset: presentAsset(req, asset) });
});

router.delete('/:id', (req, res) => {
  const asset = loadAsset(req);
  deleteAsset(req.user!, asset);
  res.status(204).end();
});

router.post('/:id/assign', requireManager, (req, res) => {
  const asset = loadAsset(req);
  const assignee = findUserById(requireId(req.body.userId, 'userId'));
  if (!assignee) throw badRequest('Employee does not exist');
  const updated = assignAsset(req.user!, asset, assignee.id, optionalString(req.body.note, 'note', 500));
  res.json({ asset: presentAsset(req, updated) });
});

router.post('/:id/return', requireManager, (req, res) => {
  const asset = loadAsset(req);
  const updated = returnAsset(req.user!, asset, optionalString(req.body.note, 'note', 500));
  res.json({ asset: presentAsset(req, updated) });
});

router.get('/:id/history', (req, res) => {
  const asset = loadAsset(req);
  res.json({ history: assignmentHistory(asset.id) });
});

export default router;
