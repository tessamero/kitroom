import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { daysUntil, formatBytes, formatDate, formatMoney, initials, label } from './format';
import { matchPath, parseHash, withQuery } from './paths';

describe('format helpers', () => {
  it('formats dates, money and sizes', () => {
    assert.equal(formatDate('2026-01-05'), '5 Jan 2026');
    assert.equal(formatDate(null), '');
    assert.equal(formatMoney(1389), '$1,389.00');
    assert.equal(formatMoney(null), '');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
    assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  });

  it('builds labels and initials', () => {
    assert.equal(label('in_progress'), 'In progress');
    assert.equal(label('ticket.created'), 'Ticket created');
    assert.equal(initials('Dana Whitlock'), 'DW');
    assert.equal(initials('Priya  Raman Iyer'), 'PR');
  });

  it('counts days until a date', () => {
    assert.equal(daysUntil('2026-12-25', new Date(2026, 11, 15, 16, 30)), 10);
    assert.equal(daysUntil('2026-12-10', new Date(2026, 11, 15)), -5);
  });
});

describe('route helpers', () => {
  it('parses the hash into a path and a query', () => {
    assert.deepEqual(parseHash(''), { path: '/', search: '' });
    assert.deepEqual(parseHash('#/assets'), { path: '/assets', search: '' });
    assert.deepEqual(parseHash('#/search?q=dock'), { path: '/search', search: 'q=dock' });
  });

  it('matches patterns and extracts parameters', () => {
    assert.deepEqual(matchPath('/assets/:id', '/assets/12'), { id: '12' });
    assert.deepEqual(matchPath('/assets', '/assets'), {});
    assert.equal(matchPath('/assets/:id', '/tickets/12'), null);
    assert.equal(matchPath('/assets/:id', '/assets'), null);
  });

  it('adds only filled-in query values', () => {
    assert.equal(withQuery('/assets', { status: 'in_stock', q: '', limit: 20, category: undefined }), '/assets?status=in_stock&limit=20');
    assert.equal(withQuery('/assets', {}), '/assets');
  });
});
