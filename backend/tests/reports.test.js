const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const h = require('./support/helpers');

/** Extracts the text drawn on a pdfkit page (standard fonts are written as hex strings inside compressed streams). */
function pdfText(buf) {
  const raw = buf.toString('latin1');
  let out = '';
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = re.exec(raw))) {
    let content;
    try {
      content = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
    } catch {
      content = m[1];
    }
    for (const hex of content.matchAll(/<([0-9a-fA-F]{2,})>/g)) out += Buffer.from(hex[1], 'hex').toString('latin1');
    out += '\n';
  }
  return out;
}

describe('Reports', () => {
  let admin;
  let client;
  let project;
  let enquiry;
  let task;
  let followUp;
  const injection = `=cmd|' /C calc'!A0`;

  before(async () => {
    admin = await h.adminToken();
    client = await h.createClient(admin, { contactPerson: injection });
    project = await h.createProject(admin, client.id, { priority: 'HIGH', status: 'IN_PROGRESS', deadline: h.dateOnly(7), budget: 5000 });
    task = await h.createTask(admin, project.id, { dueDate: h.dateOnly(2) });
    enquiry = await h.createEnquiry(admin, { source: 'EMAIL', status: 'CONTACTED' });
    followUp = await h.createFollowUp(admin, { clientId: client.id, notes: `report notes ${h.RUN}` });
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  const q = (type, qs = '') => h.api('GET', `/reports/${type}?${qs}`, { token: admin });

  it('requires authentication and validates the report type and format', async () => {
    assert.equal((await h.api('GET', '/reports/clients')).status, 401);
    assert.equal((await q('nonsense')).status, 404);
    assert.equal((await q('clients', 'format=docx')).status, 400);
  });

  describe('JSON preview contains real database rows', () => {
    it('clients', async () => {
      const r = await q('clients', `q=${encodeURIComponent(client.companyName)}`);
      assert.equal(r.status, 200);
      assert.equal(r.body.data.type, 'clients');
      assert.equal(r.body.data.total, 1);
      const row = r.body.data.rows[0];
      assert.equal(row.companyName, client.companyName);
      assert.equal(row.email, client.email);
      assert.equal(row.projects, 1);
      assert.equal(row.status, 'Active');
      assert.deepEqual(r.body.data.columns.map((c) => c.key).slice(0, 3), ['companyName', 'contactPerson', 'email']);
    });
    it('enquiries', async () => {
      const r = await q('enquiries', `q=${encodeURIComponent(enquiry.title)}`);
      assert.equal(r.body.data.total, 1);
      assert.equal(r.body.data.rows[0].source, 'Email');
      assert.equal(r.body.data.rows[0].status, 'Contacted');
    });
    it('projects (with progress and budget)', async () => {
      const r = await q('projects', `clientId=${client.id}`);
      assert.equal(r.body.data.total, 1);
      const row = r.body.data.rows[0];
      assert.equal(row.title, project.title);
      assert.equal(row.client, client.companyName);
      assert.equal(row.priority, 'High');
      assert.equal(row.status, 'In Progress');
      assert.equal(row.progress, '0%');
      assert.equal(row.budget, '5000.00');
      assert.equal(row.deadline, h.dateOnly(7));
    });
    it('tasks', async () => {
      const r = await q('tasks', `projectId=${project.id}`);
      assert.equal(r.body.data.total, 1);
      assert.equal(r.body.data.rows[0].title, task.title);
      assert.equal(r.body.data.rows[0].assignee, 'Unassigned');
    });
    it('follow-ups', async () => {
      const r = await q('followups', `clientId=${client.id}`);
      assert.equal(r.body.data.total, 1);
      assert.equal(r.body.data.rows[0].regarding, client.companyName);
      assert.match(r.body.data.rows[0].notes, /report notes/);
      assert.ok(followUp.id);
    });
  });

  describe('filters and date ranges', () => {
    it('apply to the report exactly like the list endpoints', async () => {
      assert.equal((await q('projects', `clientId=${client.id}&status=IN_PROGRESS&priority=HIGH`)).body.data.total, 1);
      assert.equal((await q('projects', `clientId=${client.id}&status=ON_HOLD`)).body.data.total, 0);
      assert.equal((await q('projects', `clientId=${client.id}&priority=LOW`)).body.data.total, 0);
      assert.equal((await q('enquiries', `q=${encodeURIComponent(enquiry.title)}&source=WEBSITE`)).body.data.total, 0);
      assert.equal((await q('enquiries', `q=${encodeURIComponent(enquiry.title)}&status=NEW,CONTACTED`)).body.data.total, 1);
      assert.equal((await q('tasks', `projectId=${project.id}&status=COMPLETED`)).body.data.total, 0);
      assert.equal((await q('clients', `q=${encodeURIComponent(client.companyName)}&status=ARCHIVED`)).body.data.total, 0);
    });

    it('date ranges are inclusive and ignore malformed dates', async () => {
      const name = encodeURIComponent(enquiry.title);
      const today = h.dateOnly(0);
      assert.equal((await q('enquiries', `q=${name}&from=${today}&to=${today}`)).body.data.total, 1);
      assert.equal((await q('enquiries', `q=${name}&from=2001-01-01&to=2001-12-31`)).body.data.total, 0);
      assert.equal((await q('enquiries', `q=${name}&from=${h.dateOnly(1)}`)).body.data.total, 0, 'from tomorrow excludes today');
      assert.equal((await q('enquiries', `q=${name}&from=not-a-date`)).body.data.total, 1);
      assert.equal((await q('projects', `clientId=${client.id}&from=${h.dateOnly(6)}&to=${h.dateOnly(8)}`)).body.data.total, 1, 'deadline range');
      assert.equal((await q('projects', `clientId=${client.id}&from=${h.dateOnly(8)}&to=${h.dateOnly(20)}`)).body.data.total, 0);
      assert.equal((await q('tasks', `projectId=${project.id}&from=${h.dateOnly(1)}&to=${h.dateOnly(3)}`)).body.data.total, 1, 'task due range');
    });

    it('reports the applied filters', async () => {
      const r = await q('projects', `clientId=${client.id}&priority=HIGH`);
      assert.ok(r.body.data.filters.some((f) => f.startsWith('priority')));
    });
  });

  describe('CSV export', () => {
    it('has the right headers, BOM, UTF-8 content type and real rows', async () => {
      const res = await h.api('GET', `/reports/projects?clientId=${client.id}&format=csv`, { token: admin, raw: true });
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), /^text\/csv; charset=utf-8/);
      assert.match(res.headers.get('content-disposition'), new RegExp(`attachment; filename="clientflow-projects-${h.dateOnly(0)}\\.csv"`));
      const bytes = Buffer.from(await res.arrayBuffer());
      assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 BOM for Excel');
      const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
      const lines = text.trim().split('\r\n');
      assert.equal(lines[0], 'Project,Client,Service,Priority,Status,Start,Deadline,Progress,Budget');
      assert.equal(lines.length, 2, 'header + one project');
      assert.ok(lines[1].startsWith(project.title));
      assert.ok(lines[1].includes(client.companyName));
      assert.ok(lines[1].includes('High,In Progress'));
      assert.ok(lines[1].endsWith('0%,5000.00'));
    });

    it('exports every report type', async () => {
      const headers = {
        clients: 'Company,Contact,Email,Phone,Location,Status,Projects,Created',
        enquiries: 'Title,Company,Contact,Service,Source,Status,Date',
        tasks: 'Task,Project,Milestone,Assignee,Priority,Status,Due',
        followups: 'Date,Client / Enquiry,Method,Notes,Next action,Status',
      };
      for (const [type, header] of Object.entries(headers)) {
        const res = await h.api('GET', `/reports/${type}?format=csv&limit=1`, { token: admin, raw: true });
        assert.equal(res.status, 200, type);
        assert.equal((await res.text()).replace(/^\uFEFF/, '').split('\r\n')[0], header, type);
      }
    });

    it('CSV respects filters: a filter with no matches yields only the header', async () => {
      const res = await h.api('GET', `/reports/clients?format=csv&q=${encodeURIComponent(`no-such-client-${h.RUN}`)}`, { token: admin, raw: true });
      const lines = (await res.text()).replace(/^\uFEFF/, '').trim().split('\r\n');
      assert.equal(lines.length, 1);
    });

    it('escapes commas/quotes and neutralises spreadsheet formula injection', async () => {
      const tricky = await h.createClient(admin, { companyName: h.uniq('Comma, "Quote" & Sons'), contactPerson: '@SUM(1+1)' });
      const res = await h.api('GET', `/reports/clients?format=csv&q=${encodeURIComponent(tricky.companyName)}`, { token: admin, raw: true });
      const text = await res.text();
      assert.ok(text.includes(`"${tricky.companyName.replace(/"/g, '""')}"`), 'commas and quotes are escaped');
      assert.ok(text.includes(",'@SUM(1+1),"), 'leading @ is neutralised');

      const inj = await h.api('GET', `/reports/clients?format=csv&q=${encodeURIComponent(client.companyName)}`, { token: admin, raw: true });
      const injText = await inj.text();
      assert.ok(injText.includes(`,'${injection},`), 'leading = is neutralised');
      assert.ok(!injText.includes(`,${injection},`));
    });
  });

  describe('PDF export', () => {
    it('returns a valid PDF with the report title, filters and real data', async () => {
      const res = await h.api('GET', `/reports/projects?clientId=${client.id}&format=pdf`, { token: admin, raw: true });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type'), 'application/pdf');
      assert.match(res.headers.get('content-disposition'), /attachment; filename="clientflow-projects-\d{4}-\d{2}-\d{2}\.pdf"/);
      const buf = Buffer.from(await res.arrayBuffer());
      assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
      assert.ok(buf.subarray(-16).toString().includes('%%EOF'), 'complete document');
      assert.ok(buf.length > 1500);
      const text = pdfText(buf);
      assert.ok(text.includes('ClientFlow'), 'brand heading');
      assert.ok(text.includes('Projects Report'), 'report title');
      assert.ok(text.includes(h.RUN), 'contains the saved project/client data');
      assert.ok(text.includes('Records: 1'), 'record count');
    });

    it('exports every report type as a PDF', async () => {
      for (const type of ['clients', 'enquiries', 'projects', 'tasks', 'followups']) {
        const res = await h.api('GET', `/reports/${type}?format=pdf`, { token: admin, raw: true });
        assert.equal(res.status, 200, type);
        assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-', type);
      }
    });

    it('an empty result still produces a valid PDF', async () => {
      const res = await h.api('GET', `/reports/clients?format=pdf&q=${encodeURIComponent(`nothing-${h.RUN}`)}`, { token: admin, raw: true });
      const buf = Buffer.from(await res.arrayBuffer());
      assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
      assert.ok(pdfText(buf).includes('No records match'));
    });

    it('large reports paginate onto several pages', async () => {
      const prisma = require('../src/utils/prisma');
      const group = h.uniq('Bulk');
      await prisma.client.createMany({ data: Array.from({ length: 70 }, (_, i) => ({ companyName: `${group} ${i}`, contactPerson: 'Bulk', email: `zztest.bulk.${h.RUN}.${i}@example.test` })) });
      const res = await h.api('GET', `/reports/clients?format=pdf&q=${encodeURIComponent(group)}`, { token: admin, raw: true });
      const buf = Buffer.from(await res.arrayBuffer());
      const pages = (buf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
      assert.ok(pages >= 2, `expected multiple pages, got ${pages}`);
      assert.match(pdfText(buf), /Records: 70/);
    });
  });
});
