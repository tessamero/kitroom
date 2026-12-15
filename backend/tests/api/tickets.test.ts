import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('tickets API', () => {
  let app: Harness;
  let manager: string;
  let employee: string;
  let colleague: string;

  before(async () => {
    app = await startHarness();
    manager = (await app.login(accounts.manager)).token;
    employee = (await app.login(accounts.employee)).token;
    colleague = (await app.login(accounts.otherEmployee)).token;
  });
  after(() => app.close());

  it('shows employees only the requests they are involved in', async () => {
    const mine = await app.request('GET', '/api/tickets', { token: employee });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.tickets.length, 2);
    assert.ok(mine.body.tickets.every((t: any) => t.requester_name === 'Dana Whitlock'));

    const all = await app.request('GET', '/api/tickets', { token: manager });
    assert.equal(all.body.tickets.length, 7);
  });

  it('filters the queue by status and priority', async () => {
    const open = await app.request('GET', '/api/tickets?status=open', { token: manager });
    assert.ok(open.body.tickets.length >= 2);
    assert.ok(open.body.tickets.every((t: any) => t.status === 'open'));
    const urgent = await app.request('GET', '/api/tickets?priority=urgent', { token: manager });
    assert.equal(urgent.body.tickets.length, 1);
  });

  it('creates a request and returns it with its allowed next steps', async () => {
    const created = await app.request('POST', '/api/tickets', {
      token: employee,
      body: { subject: 'Headset microphone crackles', description: 'Callers say I sound distorted.', category: 'hardware', priority: 'normal' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.ticket.status, 'open');

    const detail = await app.request('GET', `/api/tickets/${created.body.ticket.id}`, { token: employee });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.ticket.subject, 'Headset microphone crackles');
    assert.deepEqual(detail.body.transitions, ['in_progress', 'waiting', 'resolved']);
    assert.deepEqual(detail.body.comments, []);
  });

  it('validates new requests', async () => {
    const res = await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Hi', description: '', priority: 'whenever' } });
    assert.equal(res.status, 400);
    const badAsset = await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Broken thing', description: 'It broke', asset_id: 99999 } });
    assert.equal(badAsset.status, 400);
  });

  it('keeps internal notes away from employees', async () => {
    const queue = await app.request('GET', '/api/tickets', { token: employee });
    const wifi = queue.body.tickets.find((t: any) => t.subject.includes('Wi-Fi'));
    const asEmployee = await app.request('GET', `/api/tickets/${wifi.id}/comments`, { token: employee });
    const asManager = await app.request('GET', `/api/tickets/${wifi.id}/comments`, { token: manager });
    assert.equal(asEmployee.body.comments.length, 2);
    assert.equal(asManager.body.comments.length, 3);
  });

  it('does not let an uninvolved employee comment on or edit a request', async () => {
    const queue = await app.request('GET', '/api/tickets', { token: employee });
    const id = queue.body.tickets[0].id;
    assert.equal((await app.request('POST', `/api/tickets/${id}/comments`, { token: colleague, body: { body: 'Me too' } })).status, 404);
    assert.equal((await app.request('PUT', `/api/tickets/${id}`, { token: colleague, body: { priority: 'urgent' } })).status, 404);
  });

  it('only lets authors or staff delete comments', async () => {
    const created = await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Dock label printer offline', description: 'No lights on the printer.' } });
    const id = created.body.ticket.id;
    const staffNote = await app.request('POST', `/api/tickets/${id}/comments`, { token: manager, body: { body: 'Checking the power supply.' } });
    assert.equal(staffNote.status, 201);
    const denied = await app.request('DELETE', `/api/tickets/${id}/comments/${staffNote.body.comment.id}`, { token: employee });
    assert.equal(denied.status, 403);
    const allowed = await app.request('DELETE', `/api/tickets/${id}/comments/${staffNote.body.comment.id}`, { token: manager });
    assert.equal(allowed.status, 204);
  });

  it('only lets staff assign requests', async () => {
    const created = await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Need a second monitor', description: 'For route planning.' } });
    const id = created.body.ticket.id;
    const denied = await app.request('PUT', `/api/tickets/${id}`, { token: employee, body: { assignee_id: 1 } });
    assert.equal(denied.status, 403);
    const staff = await app.login(accounts.manager);
    const assigned = await app.request('PUT', `/api/tickets/${id}`, { token: manager, body: { assignee_id: staff.user.id } });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.ticket.assignee_name, 'Tomas Keller');
  });

  it('stores and serves an attachment', async () => {
    const created = await app.request('POST', '/api/tickets', { token: employee, body: { subject: 'Error when printing labels', description: 'Screenshot attached.' } });
    const id = created.body.ticket.id;
    const upload = await app.request('POST', `/api/tickets/${id}/attachments`, {
      token: employee,
      body: { filename: 'error-log.txt', mimeType: 'text/plain', contentBase64: Buffer.from('printer offline').toString('base64') },
    });
    assert.equal(upload.status, 201);
    assert.equal(upload.body.attachment.size_bytes, 15);
    const download = await app.request('GET', `/api/tickets/attachments/${upload.body.attachment.id}/download`, { token: employee });
    assert.equal(download.status, 200);
    assert.equal(download.text, 'printer offline');
  });

  it('exports the queue as CSV for staff only', async () => {
    assert.equal((await app.request('GET', '/api/tickets/export.csv', { token: employee })).status, 403);
    const res = await app.request('GET', '/api/tickets/export.csv?status=closed', { token: manager });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/csv/);
    assert.match(res.text.split('\n')[0], /^id,subject,category,priority,status/);
  });
});
