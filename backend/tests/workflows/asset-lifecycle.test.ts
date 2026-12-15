import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('workflow: equipment from purchase to return', () => {
  let app: Harness;
  after(() => app.close());
  before(async () => {
    app = await startHarness();
  });

  it('registers a laptop, issues it, links a request, takes it back and keeps the history', async () => {
    const manager = await app.login(accounts.manager);
    const employee = await app.login(accounts.employee);

    const created = await app.request('POST', '/api/assets', {
      token: manager.token,
      body: { asset_tag: 'HL-LT-0300', name: 'Latitude 7450', category: 'laptop', serial_number: 'LAT7450-300', purchase_cost: 1650, purchased_on: '2026-12-01', warranty_until: '2029-12-01' },
    });
    assert.equal(created.status, 201);
    const assetId = created.body.asset.id;

    const issued = await app.request('POST', `/api/assets/${assetId}/assign`, { token: manager.token, body: { userId: employee.user.id, note: 'Issued with charger and sleeve' } });
    assert.equal(issued.status, 200);
    assert.equal(issued.body.asset.status, 'assigned');
    assert.equal(issued.body.asset.assignee_name, 'Dana Whitlock');

    const profile = await app.request('GET', `/api/users/${employee.user.id}`, { token: employee.token });
    assert.ok(profile.body.assets.some((asset: any) => asset.asset_tag === 'HL-LT-0300'));

    const ticket = await app.request('POST', '/api/tickets', {
      token: employee.token,
      body: { subject: 'New laptop trackpad is unresponsive', description: 'Trackpad stops working after sleep.', category: 'hardware', asset_id: assetId },
    });
    assert.equal(ticket.body.ticket.asset_tag, 'HL-LT-0300');

    const returned = await app.request('POST', `/api/assets/${assetId}/return`, { token: manager.token, body: { note: 'Returned for trackpad repair' } });
    assert.equal(returned.status, 200);
    assert.equal(returned.body.asset.status, 'in_stock');
    assert.equal(returned.body.asset.assigned_to, null);

    const detail = await app.request('GET', `/api/assets/${assetId}`, { token: manager.token });
    assert.equal(detail.body.history.length, 1);
    assert.equal(detail.body.history[0].user_name, 'Dana Whitlock');
    assert.ok(detail.body.history[0].returned_at);
    assert.equal(detail.body.history[0].condition_note, 'Returned for trackpad repair');

    const activity = await app.request('GET', '/api/activity?entityType=asset', { token: manager.token });
    const actions = activity.body.activity.filter((entry: any) => entry.entity_id === assetId).map((entry: any) => entry.action);
    assert.deepEqual(actions, ['asset.returned', 'asset.assigned', 'asset.created']);
  });

  it('reassigns equipment between employees and closes the previous assignment', async () => {
    const manager = await app.login(accounts.manager);
    const first = await app.login(accounts.employee);
    const second = await app.login(accounts.otherEmployee);
    const stock = await app.request('GET', '/api/assets?status=in_stock&category=monitor', { token: manager.token });
    const monitor = stock.body.items[0];

    await app.request('POST', `/api/assets/${monitor.id}/assign`, { token: manager.token, body: { userId: first.user.id } });
    await app.request('POST', `/api/assets/${monitor.id}/assign`, { token: manager.token, body: { userId: second.user.id } });

    const history = await app.request('GET', `/api/assets/${monitor.id}/history`, { token: manager.token });
    assert.equal(history.body.history.length, 2);
    assert.equal(history.body.history[0].user_name, 'Marcus Obi');
    assert.equal(history.body.history[0].returned_at, null);
    assert.ok(history.body.history[1].returned_at);
  });
});
