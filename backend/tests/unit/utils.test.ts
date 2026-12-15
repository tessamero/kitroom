import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCsv, toCsv } from '../../src/utils/csv';
import { decryptField, encryptField } from '../../src/utils/fieldCrypto';
import { escapeHtml } from '../../src/utils/html';
import { deepMerge } from '../../src/utils/merge';
import { generateResetCode, generateTemporaryPassword, hashPassword, verifyPassword } from '../../src/utils/passwords';
import { listPlaceholders, renderTemplate } from '../../src/utils/templates';
import { issueToken, readToken } from '../../src/utils/tokens';

describe('csv', () => {
  it('quotes values containing separators, quotes and line breaks', () => {
    const csv = toCsv([{ name: 'Dock, Office', note: 'said "ok"', lines: 'a\nb' }]);
    assert.equal(csv, 'name,note,lines\n"Dock, Office","said ""ok""","a\nb"\n');
  });

  it('honours an explicit column order and blanks missing values', () => {
    assert.equal(toCsv([{ b: 2, a: 1 }, { a: 3 }], ['a', 'b']), 'a,b\n1,2\n3,\n');
  });

  it('round-trips through the parser', () => {
    const rows = [{ asset_tag: 'KR-1', name: 'Dock, 24 port', notes: 'line "one"' }];
    assert.deepEqual(parseCsv(toCsv(rows)), rows);
  });

  it('ignores blank lines and handles CRLF input', () => {
    assert.deepEqual(parseCsv('a,b\r\n1,2\r\n\r\n3,4\r\n'), [
      { a: '1', b: '2' },
      { a: '3', b: '4' },
    ]);
  });
});

describe('passwords', () => {
  it('verifies a matching password and rejects a different one', () => {
    const stored = hashPassword('correct horse');
    assert.equal(verifyPassword('correct horse', stored), true);
    assert.equal(verifyPassword('wrong horse', stored), false);
  });

  it('generates temporary passwords of the requested length', () => {
    assert.equal(generateTemporaryPassword().length, 10);
    assert.equal(generateTemporaryPassword(16).length, 16);
  });

  it('generates six digit reset codes', () => {
    assert.match(generateResetCode(), /^\d{6}$/);
  });
});

describe('tokens', () => {
  it('reads back the claims of an issued token', () => {
    const { token, claims } = issueToken({ sub: 7, org: 2, role: 'manager' });
    const read = readToken(token);
    assert.ok(read);
    assert.equal(read.sub, 7);
    assert.equal(read.org, 2);
    assert.equal(read.role, 'manager');
    assert.equal(read.jti, claims.jti);
  });

  it('rejects a token whose payload was changed', () => {
    const { token } = issueToken({ sub: 7, org: 2, role: 'employee' });
    const [header, , signature] = token.split('.');
    const payload = Buffer.from(JSON.stringify({ sub: 1, org: 2, role: 'admin' })).toString('base64url');
    assert.equal(readToken(`${header}.${payload}.${signature}`), null);
  });

  it('rejects expired and malformed tokens', () => {
    const { token } = issueToken({ sub: 7, org: 2, role: 'employee' }, -10);
    assert.equal(readToken(token), null);
    assert.equal(readToken('not-a-token'), null);
    assert.equal(readToken('a.b.c'), null);
  });
});

describe('field encryption', () => {
  it('round-trips a value and passes empty values through', () => {
    const stored = encryptField('DEMO-KEY-0000');
    assert.notEqual(stored, 'DEMO-KEY-0000');
    assert.equal(decryptField(stored), 'DEMO-KEY-0000');
    assert.equal(encryptField(null), null);
    assert.equal(decryptField('not base64 ciphertext'), null);
  });
});

describe('templates', () => {
  it('fills nested placeholders', () => {
    const text = renderTemplate('Hello ${user.name}, ticket #${ticket.id}', { user: { name: 'Dana' }, ticket: { id: 12 } });
    assert.equal(text, 'Hello Dana, ticket #12');
  });

  it('lists the placeholders used by a template', () => {
    assert.deepEqual(listPlaceholders('${asset.tag} for ${ user.name } and ${asset.tag}'), ['asset.tag', 'user.name']);
  });
});

describe('helpers', () => {
  it('merges nested preference objects', () => {
    const merged = deepMerge({ email: { ticketUpdates: true, assetReminders: true }, digest: 'weekly' }, { email: { assetReminders: false }, digest: 'daily' });
    assert.deepEqual(merged, { email: { ticketUpdates: true, assetReminders: false }, digest: 'daily' });
  });

  it('escapes HTML special characters', () => {
    assert.equal(escapeHtml(`<a href="x">Tom & 'Jo'</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/a&gt;');
  });
});
