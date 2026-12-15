import fs from 'node:fs';
import { Router, type Request } from 'express';
import { authenticate, requireManager } from '../middleware/auth';
import { getAsset } from '../services/assets';
import { canManageOrg, sameOrg } from '../services/permissions';
import { decodeUpload, storeTicketAttachment } from '../services/storage';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  addAttachment,
  addComment,
  allowedTransitions,
  changeStatus,
  createTicket,
  editComment,
  exportTickets,
  getAttachment,
  getComment,
  getTicket,
  listAttachments,
  listComments,
  listTickets,
  removeComment,
  updateTicket,
} from '../services/tickets';
import { findUserById } from '../services/users';
import { toCsv } from '../utils/csv';
import { badRequest, clampInt, forbidden, notFound, optionalId, requireId, requireOneOf, requireString } from '../utils/validation';
import type { Row } from '../types';

const router = Router();
router.use(authenticate);

function loadTicket(req: Request): Row {
  const ticket = getTicket(requireId(req.params.id));
  const user = req.user!;
  if (!ticket || !sameOrg(user, ticket)) throw notFound('Ticket');
  if (!canManageOrg(user) && ticket.requester_id !== user.id && ticket.assignee_id !== user.id) {
    throw notFound('Ticket');
  }
  return ticket;
}

function checkLinkedAsset(req: Request, assetId: number | null): number | null {
  if (assetId === null) return null;
  if (!sameOrg(req.user!, getAsset(assetId))) throw badRequest('Asset does not exist');
  return assetId;
}

router.get('/', (req, res) => {
  const tickets = listTickets(req.user!, {
    status: req.query.status ? String(req.query.status) : undefined,
    priority: req.query.priority ? String(req.query.priority) : undefined,
    mine: req.query.mine === 'true',
    limit: clampInt(req.query.limit, 50, 1, 200),
    offset: clampInt(req.query.offset, 0, 0, 1_000_000),
  });
  res.json({ tickets });
});

router.get('/export.csv', requireManager, (req, res) => {
  const rows = exportTickets({ status: req.query.status ? String(req.query.status) : undefined });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tickets.csv"');
  res.send(toCsv(rows));
});

router.post('/', (req, res) => {
  const ticket = createTicket(req.user!, {
    subject: requireString(req.body.subject, 'subject', { min: 4, max: 160 }),
    description: requireString(req.body.description, 'description', { min: 1, max: 8000 }),
    category: requireOneOf(req.body.category ?? 'general', 'category', TICKET_CATEGORIES),
    priority: requireOneOf(req.body.priority ?? 'normal', 'priority', TICKET_PRIORITIES),
    asset_id: checkLinkedAsset(req, optionalId(req.body.asset_id, 'asset_id')),
  });
  res.status(201).json({ ticket });
});

router.get('/attachments/:attachmentId/download', (req, res) => {
  const attachment = getAttachment(requireId(req.params.attachmentId, 'attachmentId'));
  if (!attachment || !fs.existsSync(attachment.stored_path)) throw notFound('Attachment');
  res.setHeader('Content-Type', attachment.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${attachment.file_name}"`);
  res.send(fs.readFileSync(attachment.stored_path));
});

router.get('/:id', (req, res) => {
  const ticket = getTicket(requireId(req.params.id));
  if (!ticket) throw notFound('Ticket');
  res.json({
    ticket,
    comments: listComments(ticket.id, canManageOrg(req.user!)),
    attachments: listAttachments(ticket.id),
    transitions: allowedTransitions(ticket.status),
  });
});

router.put('/:id', (req, res) => {
  const ticket = loadTicket(req);
  const body = req.body as Row;
  const changes: Row = {};
  if (body.subject !== undefined) changes.subject = requireString(body.subject, 'subject', { min: 4, max: 160 });
  if (body.description !== undefined) changes.description = requireString(body.description, 'description', { max: 8000 });
  if (body.category !== undefined) changes.category = requireOneOf(body.category, 'category', TICKET_CATEGORIES);
  if (body.priority !== undefined) changes.priority = requireOneOf(body.priority, 'priority', TICKET_PRIORITIES);
  if (body.status !== undefined) changes.status = requireOneOf(body.status, 'status', TICKET_STATUSES);
  if (body.asset_id !== undefined) changes.asset_id = checkLinkedAsset(req, optionalId(body.asset_id, 'asset_id'));
  if (body.assignee_id !== undefined) {
    if (!canManageOrg(req.user!)) throw forbidden('Only service desk staff can assign tickets');
    const assigneeId = optionalId(body.assignee_id, 'assignee_id');
    if (assigneeId && !sameOrg(req.user!, findUserById(assigneeId))) throw badRequest('Assignee does not exist');
    changes.assignee_id = assigneeId;
  }
  res.json({ ticket: updateTicket(req.user!, ticket, changes) });
});

router.post('/:id/status', (req, res) => {
  const ticket = loadTicket(req);
  const status = requireOneOf(req.body.status, 'status', TICKET_STATUSES);
  if (!allowedTransitions(ticket.status).includes(status)) {
    throw badRequest(`A ticket that is ${ticket.status} cannot be moved to ${status}`);
  }
  if (status === 'closed' && !canManageOrg(req.user!)) {
    throw forbidden('Only service desk staff can close tickets');
  }
  res.json({ ticket: changeStatus(req.user!, ticket, status) });
});

router.get('/:id/comments', (req, res) => {
  const ticket = loadTicket(req);
  res.json({ comments: listComments(ticket.id, canManageOrg(req.user!)) });
});

router.post('/:id/comments', (req, res) => {
  const ticket = loadTicket(req);
  const body = requireString(req.body.body, 'body', { min: 1, max: 8000 });
  const internal = Boolean(req.body.internal) && canManageOrg(req.user!);
  res.status(201).json({ comment: addComment(req.user!, ticket, body, internal) });
});

router.put('/:id/comments/:commentId', (req, res) => {
  const ticket = loadTicket(req);
  const comment = getComment(requireId(req.params.commentId, 'commentId'));
  if (!comment || comment.ticket_id !== ticket.id) throw notFound('Comment');
  res.json({ comment: editComment(comment.id, requireString(req.body.body, 'body', { min: 1, max: 8000 })) });
});

router.delete('/:id/comments/:commentId', (req, res) => {
  const ticket = loadTicket(req);
  const comment = getComment(requireId(req.params.commentId, 'commentId'));
  if (!comment || comment.ticket_id !== ticket.id) throw notFound('Comment');
  if (comment.author_id !== req.user!.id && !canManageOrg(req.user!)) throw forbidden();
  removeComment(comment.id);
  res.status(204).end();
});

router.post('/:id/attachments', (req, res) => {
  const ticket = loadTicket(req);
  const fileName = requireString(req.body.filename, 'filename', { max: 255 });
  const data = decodeUpload(req.body.contentBase64);
  const storedPath = storeTicketAttachment(ticket.id, fileName, data);
  const attachment = addAttachment(req.user!, ticket.id, {
    fileName,
    storedPath,
    mimeType: req.body.mimeType ? String(req.body.mimeType) : null,
    size: data.length,
  });
  const { stored_path: _path, ...publicAttachment } = attachment;
  res.status(201).json({ attachment: publicAttachment });
});

export default router;
