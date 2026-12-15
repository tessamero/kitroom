import { all, get, run } from '../db/connection';
import { renderTemplate } from '../utils/templates';
import { now } from '../utils/time';
import type { AuthUser, Row } from '../types';

export const TEMPLATE_KEYS = ['ticket_created', 'ticket_resolved', 'asset_assigned', 'asset_return_reminder'] as const;

export function getPreferences(userId: number): Row {
  const row = get('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
  if (!row) {
    return { user_id: userId, settings: {}, signature_template: null, webhook_url: null };
  }
  return { ...row, settings: JSON.parse(row.settings || '{}') };
}

export function savePreferences(userId: number, prefs: { settings: Row; signature_template: string | null; webhook_url: string | null }): Row {
  run(
    `INSERT INTO notification_preferences (user_id, settings, signature_template, webhook_url, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET settings = excluded.settings, signature_template = excluded.signature_template,
       webhook_url = excluded.webhook_url, updated_at = excluded.updated_at`,
    [userId, JSON.stringify(prefs.settings), prefs.signature_template, prefs.webhook_url, now()],
  );
  return getPreferences(userId);
}

export function listTemplates(orgId: number): Row[] {
  return all('SELECT * FROM message_templates WHERE org_id = ? ORDER BY template_key', [orgId]);
}

export function saveTemplate(user: AuthUser, key: string, subject: string, body: string): Row {
  run(
    `INSERT INTO message_templates (org_id, template_key, subject, body, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(org_id, template_key) DO UPDATE SET subject = excluded.subject, body = excluded.body,
       updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    [user.orgId, key, subject, body, user.id, now()],
  );
  return get('SELECT * FROM message_templates WHERE org_id = ? AND template_key = ?', [user.orgId, key])!;
}

export function sampleContext(user: AuthUser): Row {
  return {
    user: { name: user.fullName, email: user.email },
    ticket: { id: 1042, subject: 'Docking station not detected', status: 'in_progress', priority: 'normal' },
    asset: { tag: 'KR-LT-0042', name: 'Latitude 7450', dueDate: '2027-01-15' },
    org: { name: 'Your organization' },
  };
}

export function renderMessage(subject: string, body: string, signature: string | null, context: Row): { subject: string; body: string } {
  const renderedBody = renderTemplate(body, context);
  const renderedSignature = signature ? `\n\n${renderTemplate(signature, context)}` : '';
  return { subject: renderTemplate(subject, context), body: renderedBody + renderedSignature };
}
