import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('search, reporting, activity and notification API', () => {
  let app: Harness;
  let manager: string;
  let employee: string;

  before(async () => {
    app = await startHarness();
    manager = (await app.login(accounts.manager)).token;
    employee = (await app.login(accounts.employee)).token;
  });
  after(() => app.close());

  it('searches across assets, requests, employees and documents', async () => {
    const res = await app.request('GET', '/api/search?q=scanner', { token: manager });
    assert.equal(res.status, 200);
    const types = new Set(res.body.results.map((hit: any) => hit.type));
    assert.ok(types.has('asset'));
    assert.ok(types.has('ticket'));
    const onlyPeople = await app.request('GET', '/api/search?q=dana&types=employee', { token: manager });
    assert.deepEqual(onlyPeople.body.results.map((hit: any) => hit.title), ['Dana Whitlock']);
    const short = await app.request('GET', '/api/search?q=a', { token: manager });
    assert.deepEqual(short.body.results, []);
  });

  it('summarises the organisation for the dashboard', async () => {
    const res = await app.request('GET', '/api/reports/summary', { token: employee });
    assert.equal(res.status, 200);
    assert.equal(res.body.assets.total, 15);
    assert.equal(res.body.employees, 8);
    assert.ok(res.body.tickets.open >= 4);
    assert.ok(Array.isArray(res.body.warrantyExpiring));
  });

  it('runs a grouped report and exports it as CSV', async () => {
    const definition = { entity: 'assets', groupBy: 'category', filters: { status: ['assigned', 'in_stock'] } };
    const res = await app.request('POST', '/api/reports/run', { token: manager, body: definition });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.columns, ['category', 'total', 'value']);
    const laptops = res.body.rows.find((row: any) => row.category === 'laptop');
    assert.equal(laptops.total, 6);

    const csv = await app.request('POST', '/api/reports/run?format=csv', { token: manager, body: definition });
    assert.match(csv.text, /^category,total,value\n/);
  });

  it('rejects unknown report definitions and non-staff users', async () => {
    assert.equal((await app.request('POST', '/api/reports/run', { token: manager, body: { entity: 'payroll', groupBy: 'status' } })).status, 400);
    assert.equal((await app.request('POST', '/api/reports/run', { token: manager, body: { entity: 'tickets', groupBy: 'requester_id' } })).status, 400);
    assert.equal((await app.request('POST', '/api/reports/run', { token: employee, body: { entity: 'tickets', groupBy: 'status' } })).status, 403);
  });

  it('saves, prints and deletes a report', async () => {
    const saved = await app.request('POST', '/api/reports/saved', { token: manager, body: { name: 'Requests by category', definition: { entity: 'tickets', groupBy: 'category' } } });
    assert.equal(saved.status, 201);
    const list = await app.request('GET', '/api/reports/saved', { token: manager });
    assert.ok(list.body.reports.some((r: any) => r.name === 'Requests by category'));
    const print = await app.request('GET', `/api/reports/saved/${saved.body.report.id}/print`, { token: manager });
    assert.equal(print.status, 200);
    assert.match(print.text, /<h1>Requests by category<\/h1>/);
    assert.equal((await app.request('DELETE', `/api/reports/saved/${saved.body.report.id}`, { token: manager })).status, 204);
  });

  it('shows staff the whole activity history and employees only their own', async () => {
    await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Keyboard keys sticking', description: 'Spacebar sticks.' } });
    const own = await app.request('GET', '/api/activity', { token: employee });
    assert.ok(own.body.activity.length > 0);
    assert.ok(own.body.activity.every((entry: any) => entry.actor_name === 'Dana Whitlock'));
    const everyone = await app.request('GET', '/api/activity?entityType=ticket', { token: manager });
    assert.ok(new Set(everyone.body.activity.map((entry: any) => entry.actor_name)).size > 1);
  });

  it('reads, updates and previews notification preferences', async () => {
    const initial = await app.request('GET', '/api/notifications/preferences', { token: employee });
    assert.equal(initial.body.preferences.settings.digest, 'weekly');
    const updated = await app.request('PUT', '/api/notifications/preferences', {
      token: employee,
      body: { settings: { digest: 'daily', email: { assetReminders: false } }, signature_template: 'Regards, ${user.name}' },
    });
    assert.equal(updated.body.preferences.settings.digest, 'daily');
    assert.equal(updated.body.preferences.settings.email.ticketUpdates, true);
    assert.equal(updated.body.preferences.settings.email.assetReminders, false);

    const preview = await app.request('POST', '/api/notifications/preview', { token: employee, body: { templateKey: 'asset_assigned' } });
    assert.equal(preview.body.preview.subject, 'Equipment assigned: Latitude 7450');
    assert.match(preview.body.preview.body, /Regards, Dana Whitlock$/);
  });
});
