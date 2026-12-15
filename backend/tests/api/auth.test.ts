import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, DEMO_PASSWORD, accounts, startHarness } from '../helpers/harness';

describe('authentication API', () => {
  let app: Harness;
  before(async () => {
    app = await startHarness();
  });
  after(() => app.close());

  it('reports service health', async () => {
    const res = await app.request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.name, 'Kitroom');
  });

  it('signs in a seeded employee and returns their profile', async () => {
    const res = await app.request('POST', '/api/auth/login', { body: { email: accounts.employee, password: DEMO_PASSWORD } });
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, 'string');
    assert.equal(res.body.user.email, accounts.employee);
    assert.equal(res.body.user.password_hash, undefined);

    const me = await app.request('GET', '/api/auth/me', { token: res.body.token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.full_name, 'Dana Whitlock');
    assert.equal(me.body.organization.slug, 'harbourline');
    assert.equal(me.body.organization.join_code, undefined);
  });

  it('rejects an incorrect password', async () => {
    const res = await app.request('POST', '/api/auth/login', { body: { email: accounts.employee, password: 'nope' } });
    assert.equal(res.status, 401);
  });

  it('refuses sign-in for a deactivated account', async () => {
    const res = await app.request('POST', '/api/auth/login', { body: { email: 'nora.blake@harbourline.example', password: DEMO_PASSWORD } });
    assert.equal(res.status, 403);
  });

  it('requires a token for protected routes', async () => {
    assert.equal((await app.request('GET', '/api/assets')).status, 401);
    assert.equal((await app.request('GET', '/api/tickets', { token: 'garbage' })).status, 401);
  });

  it('registers a new employee with a valid join code', async () => {
    const body = { email: 'kai.morgan@harbourline.example', fullName: 'Kai Morgan', password: 'a-long-passphrase', organization: 'harbourline', joinCode: 'HARBOUR-JOIN-2026' };
    const res = await app.request('POST', '/api/auth/register', { body });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'employee');
    const session = await app.login(body.email, body.password);
    assert.equal(session.user.full_name, 'Kai Morgan');
  });

  it('rejects registration with a wrong join code or duplicate email', async () => {
    const base = { fullName: 'Someone Else', password: 'a-long-passphrase', organization: 'harbourline' };
    const wrongCode = await app.request('POST', '/api/auth/register', { body: { ...base, email: 'new.person@harbourline.example', joinCode: 'WRONG' } });
    assert.equal(wrongCode.status, 400);
    const duplicate = await app.request('POST', '/api/auth/register', { body: { ...base, email: accounts.employee, joinCode: 'HARBOUR-JOIN-2026' } });
    assert.equal(duplicate.status, 409);
  });

  it('validates registration input', async () => {
    const res = await app.request('POST', '/api/auth/register', { body: { email: 'bad', fullName: 'X', password: 'pw', organization: 'harbourline' } });
    assert.equal(res.status, 400);
  });

  it('accepts logout for a signed-in user', async () => {
    const { token } = await app.login(accounts.otherEmployee);
    const res = await app.request('POST', '/api/auth/logout', { token });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  });
});
