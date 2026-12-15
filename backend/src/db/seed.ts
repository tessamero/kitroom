import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { get, run, transaction } from './connection';
import { runMigrations } from './migrate';
import { createUser } from '../services/users';
import { encryptField } from '../utils/fieldCrypto';
import { daysAgo, now } from '../utils/time';
import type { Row } from '../types';

export const DEMO_PASSWORD = 'kitroom-demo';

function load<T = Row[]>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(config.seedsDir, name), 'utf8')) as T;
}

function idOf(sql: string, params: unknown[]): number {
  const row = get<{ id: number }>(sql, params);
  if (!row) throw new Error(`Seed reference not found: ${JSON.stringify(params)}`);
  return row.id;
}

const userId = (email: string) => idOf('SELECT id FROM users WHERE email = ?', [email]);
const orgId = (slug: string) => idOf('SELECT id FROM organizations WHERE slug = ?', [slug]);

export function seedDatabase(): Record<string, number> {
  const counts = { organizations: 0, departments: 0, users: 0, assets: 0, tickets: 0, comments: 0, documents: 0, templates: 0 };

  transaction(() => {
    for (const org of load('organizations.json')) {
      const { lastId } = run(
        'INSERT INTO organizations (name, slug, plan, join_code, support_email, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [org.name, org.slug, org.plan, org.join_code, org.support_email, daysAgo(400)],
      );
      counts.organizations += 1;
      for (const department of org.departments) {
        run('INSERT INTO departments (org_id, name, cost_center, created_at) VALUES (?, ?, ?, ?)', [
          lastId,
          department.name,
          department.cost_center,
          daysAgo(400),
        ]);
        counts.departments += 1;
      }
    }

    for (const user of load('users.json')) {
      const org = orgId(user.org);
      const created = createUser({
        orgId: org,
        departmentId: idOf('SELECT id FROM departments WHERE org_id = ? AND name = ?', [org, user.department]),
        email: user.email,
        fullName: user.full_name,
        password: DEMO_PASSWORD,
        role: user.role,
        title: user.title,
        phone: user.phone,
        location: user.location,
      });
      if (user.status) run('UPDATE users SET status = ? WHERE id = ?', [user.status, created.id]);
      counts.users += 1;
    }

    for (const asset of load('assets.json')) {
      const org = orgId(asset.org);
      const holder = asset.assigned_to ? userId(asset.assigned_to) : null;
      const timestamp = daysAgo(60);
      const { lastId } = run(
        `INSERT INTO assets (org_id, asset_tag, name, category, serial_number, status, purchase_cost, purchased_on,
                             warranty_until, license_key, notes, assigned_to, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          org,
          asset.asset_tag,
          asset.name,
          asset.category,
          asset.serial_number ?? null,
          asset.status ?? (holder ? 'assigned' : 'in_stock'),
          asset.purchase_cost,
          asset.purchased_on,
          asset.warranty_until,
          encryptField(asset.license_key),
          asset.notes ?? null,
          holder,
          timestamp,
          timestamp,
        ],
      );
      if (holder) {
        const admin = idOf("SELECT id FROM users WHERE org_id = ? AND role = 'admin' ORDER BY id", [org]);
        run('INSERT INTO asset_assignments (asset_id, user_id, assigned_by, assigned_at) VALUES (?, ?, ?, ?)', [
          lastId,
          holder,
          admin,
          timestamp,
        ]);
      }
      counts.assets += 1;
    }

    for (const ticket of load('tickets.json')) {
      const org = orgId(ticket.org);
      const created = daysAgo(ticket.days_ago);
      const { lastId } = run(
        `INSERT INTO tickets (org_id, requester_id, assignee_id, asset_id, subject, description, category, priority,
                              status, created_at, updated_at, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          org,
          userId(ticket.requester),
          ticket.assignee ? userId(ticket.assignee) : null,
          ticket.asset ? idOf('SELECT id FROM assets WHERE org_id = ? AND asset_tag = ?', [org, ticket.asset]) : null,
          ticket.subject,
          ticket.description,
          ticket.category,
          ticket.priority,
          ticket.status,
          created,
          created,
          ticket.status === 'closed' ? created : null,
        ],
      );
      run('INSERT INTO activity_log (org_id, actor_id, action, entity_type, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
        org,
        userId(ticket.requester),
        'ticket.created',
        'ticket',
        lastId,
        ticket.subject,
        created,
      ]);
      counts.tickets += 1;
      for (const comment of ticket.comments) {
        run('INSERT INTO ticket_comments (ticket_id, author_id, body, internal, created_at) VALUES (?, ?, ?, ?, ?)', [
          lastId,
          userId(comment.author),
          comment.body,
          Boolean(comment.internal),
          created,
        ]);
        counts.comments += 1;
      }
    }

    const documentsDir = path.join(config.storageDir, 'documents');
    fs.mkdirSync(documentsDir, { recursive: true });
    for (const [index, document] of load('documents.json').entries()) {
      const extension = path.extname(document.file_name);
      const storedName = `seed-${String(index + 1).padStart(3, '0')}${extension}`;
      fs.writeFileSync(path.join(documentsDir, storedName), document.content);
      const mime = extension === '.csv' ? 'text/csv' : extension === '.md' ? 'text/markdown' : 'text/plain';
      run(
        `INSERT INTO documents (org_id, owner_id, title, file_name, stored_name, mime_type, size_bytes, visibility, category, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orgId(document.org),
          userId(document.owner),
          document.title,
          document.file_name,
          storedName,
          mime,
          Buffer.byteLength(document.content),
          document.visibility,
          document.category,
          daysAgo(45 - index),
        ],
      );
      counts.documents += 1;
    }

    const templates = load('templates.json');
    for (const org of load('organizations.json')) {
      for (const template of templates) {
        run('INSERT INTO message_templates (org_id, template_key, subject, body, updated_at) VALUES (?, ?, ?, ?, ?)', [
          orgId(org.slug),
          template.key,
          template.subject,
          template.body,
          now(),
        ]);
        counts.templates += 1;
      }
      const admin = idOf("SELECT id FROM users WHERE org_id = ? AND role = 'admin' ORDER BY id", [orgId(org.slug)]);
      run('INSERT INTO saved_reports (org_id, created_by, name, definition, created_at) VALUES (?, ?, ?, ?, ?)', [
        orgId(org.slug),
        admin,
        'Open requests by priority',
        JSON.stringify({ entity: 'tickets', groupBy: 'priority', filters: { status: ['open', 'in_progress', 'waiting'] } }),
        daysAgo(20),
      ]);
    }
  });

  return counts;
}

if (require.main === module) {
  runMigrations();
  console.log('Seeded fictional data:', seedDatabase());
}
