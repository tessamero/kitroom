import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allowedTransitions } from '../../src/services/tickets';
import { canManageOrg, documentVisibleTo, isAdmin, sameOrg } from '../../src/services/permissions';
import {
  HttpError,
  clampInt,
  optionalDate,
  optionalNumber,
  optionalString,
  requireEmail,
  requireId,
  requireOneOf,
  requireString,
} from '../../src/utils/validation';
import type { AuthUser } from '../../src/types';

const user = (role: string, orgId = 1, id = 10): AuthUser => ({ id, orgId, role, departmentId: null, email: 'x@kitroom.example', fullName: 'X' });

describe('validation helpers', () => {
  it('trims and bounds strings', () => {
    assert.equal(requireString('  Dock  ', 'name'), 'Dock');
    assert.throws(() => requireString('', 'name'), HttpError);
    assert.throws(() => requireString('abc', 'name', { max: 2 }), /at most 2/);
    assert.throws(() => requireString(42, 'name'), /is required/);
    assert.equal(optionalString('', 'notes'), null);
  });

  it('normalises and checks email addresses', () => {
    assert.equal(requireEmail(' Dana@Harbourline.Example '), 'dana@harbourline.example');
    assert.throws(() => requireEmail('not-an-email'), /not valid/);
  });

  it('accepts only positive integer identifiers', () => {
    assert.equal(requireId('12'), 12);
    for (const bad of ['0', '-3', '1.5', 'abc', undefined]) assert.throws(() => requireId(bad), HttpError);
  });

  it('restricts values to an allowed set', () => {
    assert.equal(requireOneOf('high', 'priority', ['low', 'high'] as const), 'high');
    assert.throws(() => requireOneOf('extreme', 'priority', ['low', 'high'] as const), /must be one of/);
  });

  it('checks numbers, dates and paging values', () => {
    assert.equal(optionalNumber('19.5', 'cost'), 19.5);
    assert.throws(() => optionalNumber('-1', 'cost'), /out of range/);
    assert.equal(optionalDate('2026-01-05', 'purchased_on'), '2026-01-05');
    assert.throws(() => optionalDate('05/01/2026', 'purchased_on'), HttpError);
    assert.equal(clampInt('500', 50, 1, 200), 200);
    assert.equal(clampInt('abc', 50, 1, 200), 50);
  });
});

describe('permission helpers', () => {
  it('recognises administrators and service desk staff', () => {
    assert.equal(isAdmin(user('admin')), true);
    assert.equal(isAdmin(user('manager')), false);
    assert.equal(canManageOrg(user('manager')), true);
    assert.equal(canManageOrg(user('employee')), false);
  });

  it('compares organisations', () => {
    assert.equal(sameOrg(user('employee', 2), { org_id: 2 }), true);
    assert.equal(sameOrg(user('employee', 2), { org_id: 3 }), false);
    assert.equal(sameOrg(user('employee', 2), undefined), false);
  });

  it('applies document visibility rules', () => {
    const employee = user('employee', 1, 10);
    assert.equal(documentVisibleTo(employee, { org_id: 1, visibility: 'org', owner_id: 99 }), true);
    assert.equal(documentVisibleTo(employee, { org_id: 1, visibility: 'private', owner_id: 99 }), false);
    assert.equal(documentVisibleTo(employee, { org_id: 1, visibility: 'private', owner_id: 10 }), true);
    assert.equal(documentVisibleTo(employee, { org_id: 1, visibility: 'managers', owner_id: 99 }), false);
    assert.equal(documentVisibleTo(user('manager'), { org_id: 1, visibility: 'managers', owner_id: 99 }), true);
    assert.equal(documentVisibleTo(employee, { org_id: 2, visibility: 'org', owner_id: 99 }), false);
  });
});

describe('ticket workflow rules', () => {
  it('lists the permitted next statuses', () => {
    assert.deepEqual(allowedTransitions('open'), ['in_progress', 'waiting', 'resolved']);
    assert.deepEqual(allowedTransitions('resolved'), ['closed', 'in_progress']);
    assert.deepEqual(allowedTransitions('closed'), []);
    assert.deepEqual(allowedTransitions('unknown'), []);
  });
});
