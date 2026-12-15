import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('organisation, employees and administration API', () => {
  let app: Harness;
  let admin: string;
  let manager: string;
  let employee: string;
  let employeeId: number;
  let outsider: string;

  before(async () => {
    app = await startHarness();
    admin = (await app.login(accounts.admin)).token;
    manager = (await app.login(accounts.manager)).token;
    const session = await app.login(accounts.employee);
    employee = session.token;
    employeeId = session.user.id;
    outsider = (await app.login(accounts.otherOrgAdmin)).token;
  });
  after(() => app.close());

  it('returns the current organisation and its departments', async () => {
    const org = await app.request('GET', '/api/organizations/current', { token: employee });
    assert.equal(org.body.organization.name, 'Harbourline Freight');
    assert.equal(org.body.organization.join_code, undefined);
    const departments = await app.request('GET', '/api/organizations/departments', { token: employee });
    assert.deepEqual(departments.body.departments.map((d: any) => d.name), ['Dispatch', 'Finance', 'IT Services', 'Warehouse Operations']);
  });

  it('manages departments with the right roles', async () => {
    assert.equal((await app.request('POST', '/api/organizations/departments', { token: employee, body: { name: 'Fleet' } })).status, 403);
    const created = await app.request('POST', '/api/organizations/departments', { token: manager, body: { name: 'Fleet Maintenance', cost_center: 'HL-500' } });
    assert.equal(created.status, 201);
    const id = created.body.department.id;
    const renamed = await app.request('PUT', `/api/organizations/departments/${id}`, { token: manager, body: { name: 'Fleet', cost_center: 'HL-500' } });
    assert.equal(renamed.body.department.name, 'Fleet');
    assert.equal((await app.request('PUT', `/api/organizations/departments/${id}`, { token: outsider, body: { name: 'Taken' } })).status, 404);
    assert.equal((await app.request('DELETE', `/api/organizations/departments/${id}`, { token: manager })).status, 403);
    assert.equal((await app.request('DELETE', `/api/organizations/departments/${id}`, { token: admin })).status, 204);
  });

  it('lists the employee directory and a single profile with assigned equipment', async () => {
    const directory = await app.request('GET', '/api/users', { token: employee });
    assert.equal(directory.body.users.length, 9);
    const profile = await app.request('GET', `/api/users/${employeeId}`, { token: manager });
    assert.equal(profile.body.user.full_name, 'Dana Whitlock');
    assert.equal(profile.body.user.password_hash, undefined);
    assert.deepEqual(profile.body.assets.map((a: any) => a.asset_tag), ['HL-LT-0107']);
    assert.equal((await app.request('GET', `/api/users/${employeeId}`, { token: outsider })).status, 404);
  });

  it('lets employees update their own contact details but not a colleague', async () => {
    const own = await app.request('PUT', `/api/users/${employeeId}`, { token: employee, body: { phone: '555-0199', location: 'Dock Office, Desk 4' } });
    assert.equal(own.status, 200);
    assert.equal(own.body.user.phone, '555-0199');
    const colleague = await app.login(accounts.otherEmployee);
    const other = await app.request('PUT', `/api/users/${colleague.user.id}`, { token: employee, body: { phone: '555-0000' } });
    assert.equal(other.status, 403);
  });

  it('accepts a profile photo and rejects other file types', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const ok = await app.request('POST', `/api/users/${employeeId}/avatar`, { token: employee, body: { filename: 'me.png', contentBase64: png.toString('base64') } });
    assert.equal(ok.status, 201);
    const served = await app.request('GET', `/api/users/${employeeId}/avatar`, { token: manager });
    assert.equal(served.headers.get('content-type'), 'image/png');
    const bad = await app.request('POST', `/api/users/${employeeId}/avatar`, { token: employee, body: { filename: 'me.svg', contentBase64: 'PHN2Zy8+' } });
    assert.equal(bad.status, 400);
    const notMine = await app.request('POST', `/api/users/${employeeId}/avatar`, { token: manager, body: { filename: 'me.png', contentBase64: png.toString('base64') } });
    assert.equal(notMine.status, 403);
  });

  it('restricts the administration area to administrators', async () => {
    assert.equal((await app.request('GET', '/api/admin/overview', { token: employee })).status, 403);
    assert.equal((await app.request('GET', '/api/admin/users', { token: manager })).status, 403);
    const overview = await app.request('GET', '/api/admin/overview', { token: admin });
    assert.equal(overview.status, 200);
    assert.equal(overview.body.counts.users, 9);
    assert.equal(overview.body.counts.assets, 15);
  });

  it('deactivates and reactivates an account', async () => {
    const colleague = await app.login(accounts.otherEmployee);
    const off = await app.request('POST', `/api/admin/users/${colleague.user.id}/deactivate`, { token: admin });
    assert.equal(off.body.user.status, 'inactive');
    const blocked = await app.request('POST', '/api/auth/login', { body: { email: accounts.otherEmployee, password: 'kitroom-demo' } });
    assert.equal(blocked.status, 403);
    const on = await app.request('POST', `/api/admin/users/${colleague.user.id}/reactivate`, { token: admin });
    assert.equal(on.body.user.status, 'active');
    const self = await app.login(accounts.admin);
    assert.equal((await app.request('POST', `/api/admin/users/${self.user.id}/deactivate`, { token: admin })).status, 400);
  });

  it('edits and previews message templates', async () => {
    const saved = await app.request('PUT', '/api/admin/templates/ticket_created', { token: admin, body: { subject: 'Logged: ${ticket.subject}', body: 'Hi ${user.name}, we are on it.' } });
    assert.equal(saved.status, 200);
    const preview = await app.request('POST', '/api/admin/templates/preview', { token: admin, body: { subject: 'Logged: ${ticket.subject}', body: 'Hi ${user.name}.' } });
    assert.equal(preview.body.preview.subject, 'Logged: Docking station not detected');
    assert.equal(preview.body.preview.body, 'Hi Priya Raman.');
    assert.equal((await app.request('PUT', '/api/admin/templates/unknown', { token: admin, body: { subject: 'x', body: 'y' } })).status, 400);
  });
});
