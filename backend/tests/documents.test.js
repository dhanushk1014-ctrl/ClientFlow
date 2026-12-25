const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const h = require('./support/helpers');

const MAX = Number(process.env.TEST_MAX_FILE_BYTES);

describe('Documents', () => {
  let admin;
  let emp;
  let project;
  before(async () => {
    admin = await h.adminToken();
    emp = await h.createEmployee();
    const client = await h.createClient(admin);
    project = await h.createProject(admin, client.id);
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  const upload = (token, name, content, type, category) => {
    const form = h.textFile(name, content, type);
    if (category) form.append('category', category);
    return h.api('POST', `/projects/${project.id}/documents`, { token, form });
  };
  const storedNameOf = (id) => require('../src/utils/prisma').document.findUnique({ where: { id } }).then((d) => d.storedName);

  it('exposes the allowed extensions and size limit', async () => {
    const r = await h.api('GET', '/documents/meta', { token: admin });
    assert.equal(r.status, 200);
    assert.ok(r.body.data.allowedExtensions.includes('.pdf'));
    assert.ok(!r.body.data.allowedExtensions.includes('.exe'));
    assert.equal(r.body.data.maxFileSizeBytes, MAX);
  });

  it('uploads a supported file and stores correct metadata', async () => {
    const content = `hello document ${h.RUN}\n`;
    const r = await upload(emp.token, 'requirements.txt', content, 'text/plain', 'Requirements');
    assert.equal(r.status, 201);
    const d = r.body.data;
    assert.equal(d.originalName, 'requirements.txt');
    assert.equal(d.mimeType, 'text/plain');
    assert.equal(d.size, Buffer.byteLength(content));
    assert.equal(d.category, 'Requirements');
    assert.equal(d.projectId, project.id);
    assert.equal(d.uploadedBy.id, emp.id);
    assert.ok(d.createdAt);
    const stored = await storedNameOf(d.id);
    assert.notEqual(stored, 'requirements.txt', 'files are stored under a random name, not the user-supplied one');
    assert.ok(fs.existsSync(path.join(process.env.TEST_UPLOAD_DIR, stored)), 'file exists in storage');
  });

  it('accepts each supported type with a matching MIME type', async () => {
    const samples = [
      ['a.pdf', 'application/pdf'],
      ['a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      ['a.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
      ['a.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
      ['a.csv', 'text/csv'],
      ['a.png', 'image/png'],
      ['a.jpg', 'image/jpeg'],
      ['a.zip', 'application/zip'],
    ];
    for (const [name, type] of samples) {
      const r = await upload(admin, name, 'x', type);
      assert.equal(r.status, 201, `${name} should be accepted`);
    }
  });

  it('rejects unsupported file types (400)', async () => {
    for (const [name, type] of [['virus.exe', 'application/x-msdownload'], ['script.js', 'text/javascript'], ['page.html', 'text/html'], ['run.sh', 'text/x-shellscript'], ['noextension', 'text/plain']]) {
      const r = await upload(admin, name, 'x', type);
      assert.equal(r.status, 400, `${name} should be rejected`);
      assert.match(r.body.message, /not allowed/i);
    }
  });

  it('rejects a file whose declared MIME type does not match its extension', async () => {
    const r = await upload(admin, 'image.png', 'not really a png', 'text/plain');
    assert.equal(r.status, 400);
  });

  it('rejects files larger than the configured limit, accepts files at the limit', async () => {
    const tooBig = await upload(admin, 'big.pdf', Buffer.alloc(MAX + 1), 'application/pdf');
    assert.equal(tooBig.status, 400);
    assert.match(tooBig.body.message, /too large/i);
    const exact = await upload(admin, 'exact.pdf', Buffer.alloc(MAX), 'application/pdf');
    assert.equal(exact.status, 201);
  });

  it('rejects a request without a file, and uploads to an unknown project', async () => {
    const form = new FormData();
    form.append('category', 'Empty');
    const none = await h.api('POST', `/projects/${project.id}/documents`, { token: admin, form });
    assert.equal(none.status, 400);
    const missing = await h.api('POST', '/projects/00000000-0000-4000-8000-000000000000/documents', { token: admin, form: h.textFile('x.txt', 'x') });
    assert.equal(missing.status, 404);
    const unauth = await h.api('POST', `/projects/${project.id}/documents`, { form: h.textFile('x.txt', 'x') });
    assert.equal(unauth.status, 401);
  });

  it('downloads the exact uploaded content with attachment headers (including unicode names)', async () => {
    const content = `exact bytes ${h.RUN} ✓\n`;
    const d = (await upload(admin, 'spec ünï.txt', content, 'text/plain')).body.data;
    assert.equal(d.originalName, 'spec ünï.txt');
    const res = await h.api('GET', `/documents/${d.id}/download`, { token: emp.token, raw: true });
    assert.equal(res.status, 200);
    assert.equal(await res.text(), content);
    assert.match(res.headers.get('content-disposition'), /attachment/);
    assert.match(decodeURIComponent(res.headers.get('content-disposition')), /sp[^;]*ec ünï\.txt/);
    assert.equal(res.headers.get('content-type'), 'text/plain');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  });

  it('download requires authentication and a valid id', async () => {
    const d = (await upload(admin, 'private.txt', 'secret', 'text/plain')).body.data;
    assert.equal((await h.api('GET', `/documents/${d.id}/download`)).status, 401);
    assert.equal((await h.api('GET', '/documents/00000000-0000-4000-8000-000000000000/download', { token: admin })).status, 404);
  });

  it('lists documents by project, category, type and file name', async () => {
    const client = await h.createClient(admin);
    const p = await h.createProject(admin, client.id);
    const up = (name, type, category) => {
      const form = h.textFile(name, 'x', type);
      if (category) form.append('category', category);
      return h.api('POST', `/projects/${p.id}/documents`, { token: admin, form });
    };
    await up('Alpha-Plan.pdf', 'application/pdf', 'Plan');
    await up('beta-notes.txt', 'text/plain', 'Notes');
    const q = async (qs) => (await h.api('GET', `/documents?projectId=${p.id}&${qs}`, { token: admin })).body.data.map((d) => d.originalName).sort();
    assert.deepEqual(await q(''), ['Alpha-Plan.pdf', 'beta-notes.txt']);
    assert.deepEqual(await q('type=pdf'), ['Alpha-Plan.pdf']);
    assert.deepEqual(await q('category=Notes'), ['beta-notes.txt']);
    assert.deepEqual(await q('q=alpha'), ['Alpha-Plan.pdf']);
    assert.equal((await h.api('GET', `/documents?projectId=${p.id}`, { token: admin })).body.meta.total, 2);
  });

  describe('deletion and authorisation', () => {
    it('employees can delete their own documents; storage and database are both cleaned', async () => {
      const d = (await upload(emp.token, 'mine.txt', 'x', 'text/plain')).body.data;
      const stored = await storedNameOf(d.id);
      const file = path.join(process.env.TEST_UPLOAD_DIR, stored);
      assert.ok(fs.existsSync(file));
      assert.equal((await h.api('DELETE', `/documents/${d.id}`, { token: emp.token })).status, 200);
      assert.ok(!fs.existsSync(file), 'file removed from disk');
      assert.equal((await h.api('GET', `/documents/${d.id}/download`, { token: admin })).status, 404);
      assert.equal((await h.api('DELETE', `/documents/${d.id}`, { token: admin })).status, 404);
    });

    it('employees cannot delete documents uploaded by someone else (403); admins can', async () => {
      const d = (await upload(admin, 'admins.txt', 'x', 'text/plain')).body.data;
      const denied = await h.api('DELETE', `/documents/${d.id}`, { token: emp.token });
      assert.equal(denied.status, 403);
      assert.equal((await h.api('GET', `/documents/${d.id}/download`, { token: emp.token, raw: true })).status, 200, 'still downloadable');
      const other = await h.createEmployee();
      const theirs = (await upload(other.token, 'theirs.txt', 'x', 'text/plain')).body.data;
      assert.equal((await h.api('DELETE', `/documents/${theirs.id}`, { token: admin })).status, 200, 'admin may delete any document');
    });

    it('deleting a project removes its documents from the database and from storage', async () => {
      const client = await h.createClient(admin);
      const p = await h.createProject(admin, client.id);
      const d = (await h.api('POST', `/projects/${p.id}/documents`, { token: admin, form: h.textFile('gone.txt', 'x') })).body.data;
      const file = path.join(process.env.TEST_UPLOAD_DIR, await storedNameOf(d.id));
      assert.ok(fs.existsSync(file));
      assert.equal((await h.api('DELETE', `/projects/${p.id}`, { token: admin })).status, 200);
      assert.ok(!fs.existsSync(file));
      assert.equal(await require('../src/utils/prisma').document.count({ where: { id: d.id } }), 0);
    });
  });
});
