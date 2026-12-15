import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type Harness, accounts, startHarness } from '../helpers/harness';

const b64 = (text: string) => Buffer.from(text).toString('base64');

describe('documents API', () => {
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

  it('lists documents an employee is allowed to see', async () => {
    const res = await app.request('GET', '/api/documents', { token: employee });
    assert.equal(res.status, 200);
    const titles = res.body.documents.map((d: any) => d.title);
    assert.ok(titles.includes('Acceptable Use Policy'));
    assert.ok(!titles.includes('Scanner Vendor Service Agreement'));
    assert.ok(!titles.includes('FY2026 Hardware Budget Notes'));
  });

  it('shows manager-only documents to service desk staff', async () => {
    const res = await app.request('GET', '/api/documents?category=contract', { token: manager });
    assert.deepEqual(res.body.documents.map((d: any) => d.title), ['Scanner Vendor Service Agreement']);
  });

  it('uploads, downloads, updates and deletes a document', async () => {
    const upload = await app.request('POST', '/api/documents', {
      token: employee,
      body: { title: 'Dock printer quick guide', filename: 'dock printer guide.txt', category: 'procedure', contentBase64: b64('Load labels face up.') },
    });
    assert.equal(upload.status, 201);
    const doc = upload.body.document;
    assert.equal(doc.mime_type, 'text/plain');
    assert.notEqual(doc.stored_name, doc.file_name);

    const download = await app.request('GET', `/api/documents/${doc.id}/download`, { token: manager });
    assert.equal(download.status, 200);
    assert.equal(download.text, 'Load labels face up.');
    assert.match(download.headers.get('content-disposition') || '', /^attachment/);

    const renamed = await app.request('PUT', `/api/documents/${doc.id}`, { token: employee, body: { title: 'Dock printer guide', visibility: 'private' } });
    assert.equal(renamed.body.document.title, 'Dock printer guide');

    assert.equal((await app.request('DELETE', `/api/documents/${doc.id}`, { token: employee })).status, 204);
    assert.equal((await app.request('GET', `/api/documents/${doc.id}`, { token: employee })).status, 404);
  });

  it('rejects unsupported file types, empty files and missing names', async () => {
    const exe = await app.request('POST', '/api/documents', { token: employee, body: { filename: 'tool.exe', contentBase64: b64('MZ') } });
    assert.equal(exe.status, 400);
    const empty = await app.request('POST', '/api/documents', { token: employee, body: { filename: 'notes.txt', contentBase64: '' } });
    assert.equal(empty.status, 400);
    const unnamed = await app.request('POST', '/api/documents', { token: employee, body: { contentBase64: b64('x') } });
    assert.equal(unnamed.status, 400);
  });

  it('keeps private and other-organisation documents out of reach', async () => {
    const list = await app.request('GET', '/api/documents', { token: manager });
    const policy = list.body.documents.find((d: any) => d.title === 'Acceptable Use Policy');
    assert.equal((await app.request('GET', `/api/documents/${policy.id}`, { token: outsider })).status, 404);
    assert.equal((await app.request('GET', `/api/documents/${policy.id}/download`, { token: outsider })).status, 404);

    const agreement = list.body.documents.find((d: any) => d.title === 'Scanner Vendor Service Agreement');
    assert.equal((await app.request('GET', `/api/documents/${agreement.id}`, { token: employee })).status, 404);
  });

  it('only lets the owner or staff change a document', async () => {
    const list = await app.request('GET', '/api/documents', { token: employee });
    const policy = list.body.documents.find((d: any) => d.title === 'Acceptable Use Policy');
    assert.equal((await app.request('PUT', `/api/documents/${policy.id}`, { token: employee, body: { title: 'Changed' } })).status, 403);
    assert.equal((await app.request('DELETE', `/api/documents/${policy.id}`, { token: employee })).status, 403);
  });
});
