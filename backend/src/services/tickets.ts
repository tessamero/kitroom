import { all, get, run } from '../db/connection';
import { now } from '../utils/time';
import { recordActivity } from './activity';
import { canManageOrg } from './permissions';
import type { AuthUser, Row } from '../types';

export const TICKET_STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'] as const;
export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const TICKET_CATEGORIES = ['general', 'hardware', 'software', 'access', 'network'] as const;

const TRANSITIONS: Record<string, string[]> = {
  open: ['in_progress', 'waiting', 'resolved'],
  in_progress: ['waiting', 'resolved'],
  waiting: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

const TICKET_SELECT = `
  SELECT t.*, r.full_name AS requester_name, s.full_name AS assignee_name, a.asset_tag
    FROM tickets t
    JOIN users r ON r.id = t.requester_id
    LEFT JOIN users s ON s.id = t.assignee_id
    LEFT JOIN assets a ON a.id = t.asset_id`;

export function listTickets(user: AuthUser, filter: { status?: string; priority?: string; mine?: boolean; limit: number; offset: number }): Row[] {
  const where = ['t.org_id = ?'];
  const params: unknown[] = [user.orgId];
  if (!canManageOrg(user) || filter.mine) {
    where.push('(t.requester_id = ? OR t.assignee_id = ?)');
    params.push(user.id, user.id);
  }
  if (filter.status) {
    where.push('t.status = ?');
    params.push(filter.status);
  }
  if (filter.priority) {
    where.push('t.priority = ?');
    params.push(filter.priority);
  }
  params.push(filter.limit, filter.offset);
  return all(`${TICKET_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.updated_at DESC LIMIT ? OFFSET ?`, params);
}

export function getTicket(id: number): Row | undefined {
  return get(`${TICKET_SELECT} WHERE t.id = ?`, [id]);
}

export function exportTickets(filter: { status?: string }): Row[] {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.status) {
    where.push('t.status = ?');
    params.push(filter.status);
  }
  return all(
    `SELECT t.id, t.subject, t.category, t.priority, t.status, r.email AS requester, s.email AS assignee,
            t.created_at, t.closed_at
       FROM tickets t JOIN users r ON r.id = t.requester_id LEFT JOIN users s ON s.id = t.assignee_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY t.id`,
    params,
  );
}

export interface TicketInput {
  subject: string;
  description: string;
  category: string;
  priority: string;
  asset_id: number | null;
}

export function createTicket(user: AuthUser, input: TicketInput): Row {
  const timestamp = now();
  const { lastId } = run(
    `INSERT INTO tickets (org_id, requester_id, asset_id, subject, description, category, priority, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    [user.orgId, user.id, input.asset_id, input.subject, input.description, input.category, input.priority, timestamp, timestamp],
  );
  recordActivity({ orgId: user.orgId, actorId: user.id, action: 'ticket.created', entityType: 'ticket', entityId: lastId, detail: input.subject });
  return getTicket(lastId)!;
}

export function updateTicket(user: AuthUser, ticket: Row, changes: Row): Row {
  const next = {
    subject: changes.subject ?? ticket.subject,
    description: changes.description ?? ticket.description,
    category: changes.category ?? ticket.category,
    priority: changes.priority ?? ticket.priority,
    status: changes.status ?? ticket.status,
    assignee_id: changes.assignee_id === undefined ? ticket.assignee_id : changes.assignee_id,
    asset_id: changes.asset_id === undefined ? ticket.asset_id : changes.asset_id,
  };
  run(
    `UPDATE tickets SET subject = ?, description = ?, category = ?, priority = ?, status = ?, assignee_id = ?,
                        asset_id = ?, updated_at = ? WHERE id = ?`,
    [next.subject, next.description, next.category, next.priority, next.status, next.assignee_id, next.asset_id, now(), ticket.id],
  );
  recordActivity({ orgId: ticket.org_id, actorId: user.id, action: 'ticket.updated', entityType: 'ticket', entityId: ticket.id });
  return getTicket(ticket.id)!;
}

export function allowedTransitions(status: string): string[] {
  return TRANSITIONS[status] ?? [];
}

export function changeStatus(user: AuthUser, ticket: Row, status: string): Row {
  const timestamp = now();
  run('UPDATE tickets SET status = ?, updated_at = ?, closed_at = ? WHERE id = ?', [
    status,
    timestamp,
    status === 'closed' ? timestamp : null,
    ticket.id,
  ]);
  recordActivity({
    orgId: ticket.org_id,
    actorId: user.id,
    action: 'ticket.status_changed',
    entityType: 'ticket',
    entityId: ticket.id,
    detail: `${ticket.status} -> ${status}`,
  });
  return getTicket(ticket.id)!;
}

export function listComments(ticketId: number, includeInternal: boolean): Row[] {
  return all(
    `SELECT c.*, u.full_name AS author_name, u.role AS author_role
       FROM ticket_comments c JOIN users u ON u.id = c.author_id
      WHERE c.ticket_id = ? ${includeInternal ? '' : 'AND c.internal = 0'}
      ORDER BY c.id`,
    [ticketId],
  );
}

export function getComment(id: number): Row | undefined {
  return get('SELECT * FROM ticket_comments WHERE id = ?', [id]);
}

export function addComment(user: AuthUser, ticket: Row, body: string, internal: boolean): Row {
  const timestamp = now();
  const { lastId } = run('INSERT INTO ticket_comments (ticket_id, author_id, body, internal, created_at) VALUES (?, ?, ?, ?, ?)', [
    ticket.id,
    user.id,
    body,
    internal,
    timestamp,
  ]);
  run('UPDATE tickets SET updated_at = ? WHERE id = ?', [timestamp, ticket.id]);
  recordActivity({ orgId: ticket.org_id, actorId: user.id, action: 'ticket.commented', entityType: 'ticket', entityId: ticket.id });
  return getComment(lastId)!;
}

export function editComment(id: number, body: string): Row {
  run('UPDATE ticket_comments SET body = ?, updated_at = ? WHERE id = ?', [body, now(), id]);
  return getComment(id)!;
}

export function removeComment(id: number): void {
  run('DELETE FROM ticket_comments WHERE id = ?', [id]);
}

export function listAttachments(ticketId: number): Row[] {
  return all(
    `SELECT a.id, a.ticket_id, a.file_name, a.mime_type, a.size_bytes, a.created_at, u.full_name AS uploaded_by_name
       FROM attachments a JOIN users u ON u.id = a.uploaded_by WHERE a.ticket_id = ? ORDER BY a.id`,
    [ticketId],
  );
}

export function getAttachment(id: number): Row | undefined {
  return get('SELECT * FROM attachments WHERE id = ?', [id]);
}

export function addAttachment(user: AuthUser, ticketId: number, file: { fileName: string; storedPath: string; mimeType: string | null; size: number }): Row {
  const { lastId } = run(
    'INSERT INTO attachments (ticket_id, uploaded_by, file_name, stored_path, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [ticketId, user.id, file.fileName, file.storedPath, file.mimeType, file.size, now()],
  );
  return getAttachment(lastId)!;
}
