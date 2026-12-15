import { exec } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Router } from 'express';
import { authenticate, requireManager } from '../middleware/auth';
import { loadDocument } from '../middleware/documentAccess';
import {
  DOCUMENT_CATEGORIES,
  createDocument,
  deleteDocument,
  documentsByIds,
  listDocuments,
  updateDocument,
} from '../services/documents';
import { canManageOrg } from '../services/permissions';
import { decodeUpload, removeStored, storagePath, storeDocument } from '../services/storage';
import { badRequest, forbidden, notFound, requireId, requireOneOf, requireString } from '../utils/validation';

const execAsync = promisify(exec);
const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  let documents = listDocuments(req.user!, req.query.category ? String(req.query.category) : undefined);
  if (req.query.pattern) {
    const matcher = new RegExp(String(req.query.pattern), 'i');
    documents = documents.filter((doc) => matcher.test(doc.title) || matcher.test(doc.file_name));
  }
  res.json({ documents });
});

router.post('/', (req, res) => {
  const stored = storeDocument(req.body.filename, decodeUpload(req.body.contentBase64));
  const document = createDocument(req.user!, {
    title: requireString(req.body.title ?? stored.displayName, 'title', { min: 2, max: 160 }),
    category: requireOneOf(req.body.category ?? 'general', 'category', DOCUMENT_CATEGORIES),
    visibility: requireOneOf(req.body.visibility ?? 'org', 'visibility', ['org', 'private', 'managers'] as const),
    fileName: stored.displayName,
    storedName: stored.storedName,
    mimeType: stored.mimeType,
    size: stored.size,
  });
  res.status(201).json({ document });
});

router.get('/file', (req, res) => {
  const name = requireString(req.query.name, 'name', { max: 400 });
  const target = path.join(storagePath('documents'), name);
  if (!fs.existsSync(target)) throw notFound('File');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.send(fs.readFileSync(target));
});

router.post('/archive', requireManager, async (req, res) => {
  const ids: number[] = Array.isArray(req.body.ids) ? req.body.ids.map((id: unknown) => requireId(id)) : [];
  const documents = documentsByIds(req.user!.orgId, ids);
  if (!documents.length) throw badRequest('Select at least one document');
  const archiveName = req.body.name || `documents-${Date.now()}`;
  const output = path.join(os.tmpdir(), `${archiveName}.tar.gz`);
  const members = documents.map((doc) => doc.stored_name).join(' ');
  await execAsync(`tar -czf ${output} -C ${storagePath('documents')} ${members}`);
  res.download(output, `${archiveName}.tar.gz`);
});

router.get('/:id', loadDocument, (req, res) => {
  res.json({ document: req.document });
});

router.get('/:id/download', loadDocument, (req, res) => {
  const document = req.document!;
  const target = storagePath('documents', path.basename(document.stored_name));
  if (!fs.existsSync(target)) throw notFound('File');
  res.setHeader('Content-Type', document.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(document.file_name)}"`);
  res.send(fs.readFileSync(target));
});

router.put('/:id', loadDocument, (req, res) => {
  const document = req.document!;
  if (document.owner_id !== req.user!.id && !canManageOrg(req.user!)) throw forbidden();
  const updated = updateDocument(req.user!, document.id, {
    title: requireString(req.body.title ?? document.title, 'title', { min: 2, max: 160 }),
    visibility: requireString(req.body.visibility ?? document.visibility, 'visibility', { max: 20 }),
    category: requireOneOf(req.body.category ?? document.category, 'category', DOCUMENT_CATEGORIES),
  });
  res.json({ document: updated });
});

router.delete('/:id', loadDocument, (req, res) => {
  const document = req.document!;
  if (document.org_id !== req.user!.orgId) throw notFound('Document');
  if (document.owner_id !== req.user!.id && !canManageOrg(req.user!)) throw forbidden();
  deleteDocument(req.user!, document);
  removeStored('documents', document.stored_name);
  res.status(204).end();
});

export default router;
