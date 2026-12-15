import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

describe('workflow: onboarding and account recovery', () => {
  let app: Harness;
  before(async () => {
    app = await startHarness();
  });
  after(() => app.close());

  it('onboards a new employee who then sets their own password', async () => {
    const manager = await app.login(accounts.manager);
    const departments = await app.request('GET', '/api/organizations/departments', { token: manager.token });
    const dispatch = departments.body.departments.find((d: any) => d.name === 'Dispatch');

    const created = await app.request('POST', '/api/users', {
      token: manager.token,
      body: { email: 'rosa.lin@harbourline.example', fullName: 'Rosa Lin', departmentId: dispatch.id, title: 'Dispatch Coordinator' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'employee');
    assert.equal(typeof created.body.temporaryPassword, 'string');

    const first = await app.login('rosa.lin@harbourline.example', created.body.temporaryPassword);
    const changed = await app.request('PUT', `/api/users/${first.user.id}/password`, { token: first.token, body: { newPassword: 'a-new-long-passphrase' } });
    assert.equal(changed.status, 200);

    const again = await app.login('rosa.lin@harbourline.example', 'a-new-long-passphrase');
    assert.equal(again.user.department_id, dispatch.id);
    const old = await app.request('POST', '/api/auth/login', { body: { email: 'rosa.lin@harbourline.example', password: created.body.temporaryPassword } });
    assert.equal(old.status, 401);
  });

  it('does not let a manager create an administrator', async () => {
    const manager = await app.login(accounts.manager);
    const res = await app.request('POST', '/api/users', { token: manager.token, body: { email: 'root@harbourline.example', fullName: 'Root User', role: 'admin' } });
    assert.equal(res.status, 403);
  });

  it('recovers an account with a reset code', async () => {
    const requested = await app.request('POST', '/api/auth/forgot-password', { body: { email: accounts.otherEmployee } });
    assert.equal(requested.status, 200);
    assert.match(requested.body.resetCode, /^\d{6}$/);

    const wrong = await app.request('POST', '/api/auth/reset-password', { body: { email: accounts.otherEmployee, code: 'abcdef', newPassword: 'another-long-passphrase' } });
    assert.equal(wrong.status, 400);

    const reset = await app.request('POST', '/api/auth/reset-password', { body: { email: accounts.otherEmployee, code: requested.body.resetCode, newPassword: 'another-long-passphrase' } });
    assert.equal(reset.status, 200);

    const session = await app.login(accounts.otherEmployee, 'another-long-passphrase');
    assert.equal(session.user.email, accounts.otherEmployee);

    const reused = await app.request('POST', '/api/auth/reset-password', { body: { email: accounts.otherEmployee, code: requested.body.resetCode, newPassword: 'yet-another-passphrase' } });
    assert.equal(reused.status, 400);
  });

  it('gives the same answer for unknown addresses when a reset is requested', async () => {
    const res = await app.request('POST', '/api/auth/forgot-password', { body: { email: 'nobody@harbourline.example' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.resetCode, undefined);
  });
});
