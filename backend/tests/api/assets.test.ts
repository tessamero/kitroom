import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('assets API', () => {
  let app: Harness;
  let manager: string;
  let employee: string;
  let outsider: string;

  before(async () => {
    app = await startHarness();
    manager = (await app.login(accounts.manager)).token;
    employee = (await app.login(accounts.employee)).token;
    outsider = (await app.login(accounts.otherOrgAdmin)).token;
  });
  after(() => app.close());

  it('lists the inventory of the signed-in organisation', async () => {
    const res = await app.request('GET', '/api/assets', { token: employee });
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 15);
    assert.ok(res.body.items.every((item: any) => item.asset_tag.startsWith('HL-')));
  });

  it('filters by status, category and search text', async () => {
    const stock = await app.request('GET', '/api/assets?status=in_stock', { token: employee });
    assert.ok(stock.body.items.length > 0);
    assert.ok(stock.body.items.every((item: any) => item.status === 'in_stock'));

    const laptops = await app.request('GET', '/api/assets?category=laptop&sort=name&dir=desc', { token: employee });
    assert.ok(laptops.body.items.every((item: any) => item.category === 'laptop'));
    const names = laptops.body.items.map((item: any) => item.name);
    assert.deepEqual(names, [...names].sort().reverse());

    const search = await app.request('GET', '/api/assets?q=Zebra', { token: employee });
    assert.equal(search.body.total, 2);
  });

  it('pages through results', async () => {
    const first = await app.request('GET', '/api/assets?limit=5&offset=0', { token: employee });
    const second = await app.request('GET', '/api/assets?limit=5&offset=5', { token: employee });
    assert.equal(first.body.items.length, 5);
    assert.equal(second.body.items.length, 5);
    assert.notEqual(first.body.items[0].id, second.body.items[0].id);
  });

  it('lets service desk staff create, update and read an asset', async () => {
    const created = await app.request('POST', '/api/assets', {
      token: manager,
      body: { asset_tag: 'HL-LT-0200', name: 'EliteBook 840 G11', category: 'laptop', serial_number: 'EB840-0200', purchase_cost: 1420, purchased_on: '2026-11-02', license_key: 'DEMO-0000-TEST' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.asset.status, 'in_stock');
    assert.equal(created.body.asset.license_key, 'DEMO-0000-TEST');
    const id = created.body.asset.id;

    const updated = await app.request('PUT', `/api/assets/${id}`, {
      token: manager,
      body: { asset_tag: 'HL-LT-0200', name: 'EliteBook 840 G11', category: 'laptop', status: 'in_repair', notes: 'Keyboard replacement' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.asset.status, 'in_repair');

    const asEmployee = await app.request('GET', `/api/assets/${id}`, { token: employee });
    assert.equal(asEmployee.status, 200);
    assert.equal(asEmployee.body.asset.license_key, undefined);
  });

  it('rejects invalid asset details', async () => {
    const res = await app.request('POST', '/api/assets', { token: manager, body: { asset_tag: 'X', name: 'Thing', category: 'spaceship' } });
    assert.equal(res.status, 400);
  });

  it('does not let employees create or edit assets', async () => {
    const create = await app.request('POST', '/api/assets', { token: employee, body: { asset_tag: 'HL-XX-1', name: 'Nope', category: 'laptop' } });
    assert.equal(create.status, 403);
    const list = await app.request('GET', '/api/assets?limit=1', { token: employee });
    const edit = await app.request('PUT', `/api/assets/${list.body.items[0].id}`, { token: employee, body: {} });
    assert.equal(edit.status, 403);
  });

  it('hides assets that belong to another organisation', async () => {
    const list = await app.request('GET', '/api/assets?limit=1', { token: employee });
    const id = list.body.items[0].id;
    assert.equal((await app.request('GET', `/api/assets/${id}`, { token: outsider })).status, 404);
    assert.equal((await app.request('PUT', `/api/assets/${id}`, { token: outsider, body: {} })).status, 404);
  });

  it('imports assets from CSV and JSON', async () => {
    const csv = 'asset_tag,name,category,serial_number\nHL-KB-0001,Ergo Keyboard,peripheral,KB-1\nHL-KB-0002,Ergo Keyboard,peripheral,KB-2\n';
    const fromCsv = await app.request('POST', '/api/assets/import', { token: manager, body: { format: 'csv', content: csv } });
    assert.equal(fromCsv.status, 201);
    assert.equal(fromCsv.body.imported, 2);

    const json = JSON.stringify([{ asset_tag: 'HL-HS-0001', name: 'Headset', category: 'peripheral' }]);
    const fromJson = await app.request('POST', '/api/assets/import', { token: manager, body: { format: 'json', content: json } });
    assert.equal(fromJson.body.imported, 1);

    const found = await app.request('GET', '/api/assets?q=Ergo', { token: manager });
    assert.equal(found.body.total, 2);
  });
});
