import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('workflow: support request from report to closure', () => {
  let app: Harness;
  before(async () => {
    app = await startHarness();
  });
  after(() => app.close());

  it('moves a request through triage, conversation, resolution and closure', async () => {
    const employee = await app.login(accounts.employee);
    const manager = await app.login(accounts.manager);

    const created = await app.request('POST', '/api/tickets', {
      token: employee.token,
      body: { subject: 'Cannot print dispatch manifests', description: 'Manifest printer shows offline since 8am.', category: 'hardware', priority: 'high' },
    });
    const id = created.body.ticket.id;
    const path = `/api/tickets/${id}`;

    const assigned = await app.request('PUT', path, { token: manager.token, body: { assignee_id: manager.user.id } });
    assert.equal(assigned.body.ticket.assignee_name, 'Tomas Keller');

    const started = await app.request('POST', `${path}/status`, { token: manager.token, body: { status: 'in_progress' } });
    assert.equal(started.body.ticket.status, 'in_progress');

    await app.request('POST', `${path}/comments`, { token: manager.token, body: { body: 'Is the printer showing a paper jam light?' } });
    await app.request('POST', `${path}/comments`, { token: manager.token, body: { body: 'Spare fuser is in cabinet 2.', internal: true } });
    const reply = await app.request('POST', `${path}/comments`, { token: employee.token, body: { body: 'Yes, amber light is on.' } });
    assert.equal(reply.status, 201);

    const edited = await app.request('PUT', `${path}/comments/${reply.body.comment.id}`, { token: employee.token, body: { body: 'Yes, the amber light is flashing.' } });
    assert.equal(edited.body.comment.body, 'Yes, the amber light is flashing.');
    assert.ok(edited.body.comment.updated_at);

    const seenByEmployee = await app.request('GET', path, { token: employee.token });
    assert.equal(seenByEmployee.body.comments.length, 2);

    const skipped = await app.request('POST', `${path}/status`, { token: manager.token, body: { status: 'closed' } });
    assert.equal(skipped.status, 400);

    const resolved = await app.request('POST', `${path}/status`, { token: manager.token, body: { status: 'resolved' } });
    assert.equal(resolved.body.ticket.status, 'resolved');

    const employeeClose = await app.request('POST', `${path}/status`, { token: employee.token, body: { status: 'closed' } });
    assert.equal(employeeClose.status, 403);

    const closed = await app.request('POST', `${path}/status`, { token: manager.token, body: { status: 'closed' } });
    assert.equal(closed.body.ticket.status, 'closed');
    assert.ok(closed.body.ticket.closed_at);

    const reopened = await app.request('POST', `${path}/status`, { token: manager.token, body: { status: 'in_progress' } });
    assert.equal(reopened.status, 400);

    const final = await app.request('GET', path, { token: manager.token });
    assert.deepEqual(final.body.transitions, []);
    assert.equal(final.body.comments.length, 3);
  });
});
