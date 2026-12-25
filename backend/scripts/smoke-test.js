// End-to-end smoke test against a RUNNING API (npm run dev / npm start in another terminal).
// It exercises the full workflow with real database records and prints PASS/FAIL per check.
//   npm run smoke
// Uses ADMIN_EMAIL / ADMIN_PASSWORD from .env. Test records are prefixed "SMOKE" and left in the database.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BASE = process.env.API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
const RUN = Date.now().toString(36);

let passed = 0;
let failed = 0;
const check = (name, cond, extra) => {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : '');
  }
};

async function api(method, url, { token, body, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + url, { method, headers, body: payload });
  if (raw) return res;
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, body: json };
}

const iso = (days) => new Date(Date.now() + days * 86400000).toISOString();

async function main() {
  console.log(`Smoke test against ${BASE}\n`);

  console.log('Auth & roles');
  let r = await api('POST', '/auth/login', { body: { email: ADMIN.email, password: 'wrong-password-1' } });
  check('login with wrong password -> 401', r.status === 401, r);
  r = await api('POST', '/auth/login', { body: ADMIN });
  check('admin login -> 200 + token', r.status === 200 && !!r.body.token, r);
  const admin = r.body.token;
  check('password hash is never returned', !JSON.stringify(r.body).includes('passwordHash'));
  r = await api('GET', '/clients');
  check('protected route without token -> 401', r.status === 401, r);

  const empEmail = `smoke.emp.${RUN}@example.com`;
  r = await api('POST', '/users', { token: admin, body: { name: 'Smoke Employee', email: empEmail, password: 'Employee123', role: 'EMPLOYEE' } });
  check('admin creates employee -> 201', r.status === 201, r);
  const empId = r.body?.data?.id;
  r = await api('POST', '/auth/login', { body: { email: empEmail, password: 'Employee123' } });
  const emp = r.body.token;
  check('employee login works', !!emp, r);
  r = await api('POST', '/users', { token: emp, body: { name: 'x', email: `x${RUN}@example.com`, password: 'Employee123' } });
  check('employee cannot create users -> 403', r.status === 403, r);

  console.log('\nValidation');
  r = await api('POST', '/clients', { token: admin, body: { companyName: '', contactPerson: 'A', email: 'not-an-email' } });
  check('invalid client -> 400 with details', r.status === 400 && Array.isArray(r.body.details), r);

  console.log('\nClients');
  const company = `SMOKE Acme ${RUN}`;
  r = await api('POST', '/clients', { token: admin, body: { companyName: company, contactPerson: 'Jane Doe', email: `jane.${RUN}@acme.test`, phone: '+91 98765 43210', website: 'acme.test', location: 'Chennai' } });
  check('create client -> 201', r.status === 201, r);
  const client = r.body.data;
  r = await api('POST', '/clients', { token: admin, body: { companyName: company.toUpperCase(), contactPerson: 'Jane Doe', email: client.email } });
  check('duplicate client (case-insensitive) -> 409', r.status === 409, r);
  r = await api('GET', `/clients?q=${encodeURIComponent('smoke acme ' + RUN)}`, { token: admin });
  check('search clients by company name', r.body.data?.some((c) => c.id === client.id), r);
  r = await api('GET', `/clients?q=jane.${RUN}`, { token: admin });
  check('search clients by contact email', r.body.data?.some((c) => c.id === client.id), r);
  r = await api('PUT', `/clients/${client.id}`, { token: admin, body: { notes: 'Updated by smoke test' } });
  check('edit client (partial) keeps other fields', r.status === 200 && r.body.data.notes === 'Updated by smoke test' && r.body.data.companyName === company, r);

  console.log('\nEnquiries');
  r = await api('GET', '/services', { token: admin });
  const service = r.body.data?.[0];
  check('service categories are seeded', !!service, r);
  const enqBody = { title: `SMOKE website revamp ${RUN}`, companyName: `SMOKE Globex ${RUN}`, contactPerson: 'Hank Scorpio', email: `hank.${RUN}@globex.test`, serviceCategoryId: service.id, source: 'REFERRAL', description: 'Needs a new site' };
  r = await api('POST', '/enquiries', { token: admin, body: enqBody });
  check('create enquiry -> 201 status NEW', r.status === 201 && r.body.data.status === 'NEW', r);
  const enq = r.body.data;
  r = await api('POST', `/enquiries/${enq.id}/convert`, { token: admin, body: {} });
  check('convert non-confirmed enquiry -> 400', r.status === 400, r);
  r = await api('POST', '/followups', { token: emp, body: { enquiryId: enq.id, followUpDate: iso(-2), notes: 'Initial call', method: 'PHONE', nextAction: 'Send proposal' } });
  check('employee adds follow-up to enquiry -> 201', r.status === 201, r);
  const overdueFu = r.body.data;
  r = await api('PUT', `/enquiries/${enq.id}`, { token: emp, body: { status: 'CONFIRMED' } });
  check('update enquiry status -> CONFIRMED', r.status === 200 && r.body.data.status === 'CONFIRMED', r);
  r = await api('GET', `/enquiries?status=CONFIRMED&source=REFERRAL&q=${RUN}`, { token: admin });
  check('filter enquiries by status + source', r.body.data?.length === 1 && r.body.data[0].id === enq.id, r);
  r = await api('GET', `/enquiries?from=2000-01-01&to=2000-01-02&q=${RUN}`, { token: admin });
  check('filter enquiries by date range (no match)', r.body.data?.length === 0, r);
  r = await api('POST', `/enquiries/${enq.id}/convert`, { token: admin, body: {} });
  check('convert confirmed enquiry -> 201 + client created', r.status === 201 && !!r.body.data.client.id, r);
  const converted = r.body.data.client;
  r = await api('POST', `/enquiries/${enq.id}/convert`, { token: admin, body: {} });
  check('convert twice -> 409 ALREADY_CONVERTED', r.status === 409 && r.body.code === 'ALREADY_CONVERTED', r);

  // duplicate protection on a second enquiry from the same company/email
  r = await api('POST', '/enquiries', { token: admin, body: { ...enqBody, title: `SMOKE second ${RUN}`, status: 'CONFIRMED' } });
  const enq2 = r.body.data;
  r = await api('POST', `/enquiries/${enq2.id}/convert`, { token: admin, body: {} });
  check('duplicate-client conversion is blocked -> 409 DUPLICATE_CLIENT', r.status === 409 && r.body.code === 'DUPLICATE_CLIENT' && r.body.matches.length === 1, r);
  r = await api('POST', `/enquiries/${enq2.id}/convert`, { token: admin, body: { linkToClientId: converted.id } });
  check('convert by linking to the existing client -> 201', r.status === 201 && r.body.data.enquiry.clientId === converted.id, r);
  r = await api('DELETE', `/enquiries/${enq.id}`, { token: admin });
  check('converted enquiry cannot be deleted -> 409', r.status === 409, r);

  console.log('\nFollow-ups');
  r = await api('GET', `/clients/${converted.id}`, { token: admin });
  check('follow-up history moved to client profile', r.body.data?.followUps?.some((f) => f.id === overdueFu.id), r);
  check('client profile lists its enquiries', r.body.data?.enquiries?.length === 2, r);
  r = await api('GET', '/followups?view=overdue', { token: admin });
  check('overdue follow-ups listed', r.body.data?.some((f) => f.id === overdueFu.id), r);
  r = await api('POST', `/followups/${overdueFu.id}/complete`, { token: emp, body: { notes: 'Client interested', next: { followUpDate: iso(3), notes: 'Review proposal', method: 'VIDEO_CALL', nextAction: 'Sign contract' } } });
  check('complete follow-up + schedule next -> 200', r.status === 200 && r.body.data.completed.status === 'COMPLETED' && !!r.body.data.next, r);
  const nextFu = r.body.data.next;
  r = await api('GET', '/followups?view=upcoming', { token: admin });
  check('upcoming follow-ups include the new one', r.body.data?.some((f) => f.id === nextFu.id), r);
  r = await api('GET', '/followups?view=overdue', { token: admin });
  check('completed follow-up no longer overdue', !r.body.data?.some((f) => f.id === overdueFu.id), r);
  r = await api('POST', '/followups', { token: admin, body: { followUpDate: iso(1), notes: 'orphan' } });
  check('follow-up without client/enquiry -> 400', r.status === 400, r);

  console.log('\nProjects, milestones, tasks');
  r = await api('POST', '/projects', { token: admin, body: { title: `SMOKE Portal ${RUN}`, clientId: client.id, serviceCategoryId: service.id, scope: 'Phase 1', startDate: iso(-5), deadline: iso(-1), priority: 'HIGH', budget: 250000 } });
  check('create project -> 201 PLANNING', r.status === 201 && r.body.data.status === 'PLANNING', r);
  const project = r.body.data;
  r = await api('POST', '/projects', { token: admin, body: { title: 'bad dates', clientId: client.id, startDate: iso(5), deadline: iso(1) } });
  check('deadline before start -> 400', r.status === 400, r);
  r = await api('GET', '/projects?overdue=true&clientId=' + client.id, { token: admin });
  check('overdue project identified', r.body.data?.some((p) => p.id === project.id && p.isOverdue), r);
  r = await api('POST', `/projects/${project.id}/milestones`, { token: emp, body: { title: 'Design', dueDate: iso(10) } });
  check('create milestone -> 201', r.status === 201, r);
  const ms = r.body.data;
  const mkTask = (title, extra = {}) => api('POST', '/tasks', { token: emp, body: { projectId: project.id, milestoneId: ms.id, title, assignedToId: empId, dueDate: iso(-1), ...extra } });
  r = await mkTask('Wireframes');
  const t1 = r.body.data;
  r = await mkTask('Mockups');
  const t2 = r.body.data;
  check('create tasks -> 201', !!t1?.id && !!t2?.id, r);
  r = await api('GET', '/tasks?overdue=true&projectId=' + project.id, { token: admin });
  check('overdue tasks listed', r.body.data?.length === 2, r);
  r = await api('GET', `/tasks?mine=true&projectId=${project.id}`, { token: emp });
  check('"my tasks" filter works', r.body.data?.length === 2, r);
  r = await api('PATCH', `/tasks/${t1.id}/status`, { token: emp, body: { status: 'COMPLETED' } });
  check('mark task completed', r.status === 200 && r.body.data.status === 'COMPLETED', r);
  r = await api('GET', `/projects/${project.id}`, { token: admin });
  check('project progress = 50% (1 of 2 tasks)', r.body.data.progress.percent === 50, r.body.data?.progress);
  check('milestone progress = 50% + IN_PROGRESS', r.body.data.milestones[0].progress.percent === 50 && r.body.data.milestones[0].status === 'IN_PROGRESS', r.body.data?.milestones);
  check('project auto-moved PLANNING -> IN_PROGRESS', r.body.data.status === 'IN_PROGRESS', r.body.data?.status);
  await api('PATCH', `/tasks/${t2.id}/status`, { token: emp, body: { status: 'COMPLETED' } });
  r = await api('GET', `/projects/${project.id}`, { token: admin });
  check('project progress = 100% and milestone COMPLETED', r.body.data.progress.percent === 100 && r.body.data.milestones[0].status === 'COMPLETED', r.body.data?.progress);
  r = await api('PATCH', `/projects/${project.id}`, { token: emp, body: { status: 'UNDER_REVIEW', priority: 'CRITICAL' } });
  check('partial update of project status + priority', r.status === 200 && r.body.data.status === 'UNDER_REVIEW' && r.body.data.priority === 'CRITICAL', r);
  r = await api('GET', `/projects?status=UNDER_REVIEW&priority=CRITICAL&clientId=${client.id}&serviceCategoryId=${service.id}`, { token: admin });
  check('filter projects by client/service/priority/status', r.body.data?.length === 1, r);
  r = await api('DELETE', `/tasks/${t2.id}`, { token: emp });
  check('employee cannot delete tasks -> 403', r.status === 403, r);

  console.log('\nDocuments');
  const content = `smoke document ${RUN}\n`;
  const form = new FormData();
  form.append('category', 'Contract');
  form.append('file', new Blob([content], { type: 'text/plain' }), 'spec ünï.txt');
  r = await api('POST', `/projects/${project.id}/documents`, { token: emp, form });
  check('upload allowed file -> 201 with metadata', r.status === 201 && r.body.data.size === content.length && r.body.data.originalName === 'spec ünï.txt', r);
  const doc = r.body.data;
  const bad = new FormData();
  bad.append('file', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'virus.exe');
  r = await api('POST', `/projects/${project.id}/documents`, { token: emp, form: bad });
  check('upload .exe is rejected -> 400', r.status === 400, r);
  const big = new FormData();
  big.append('file', new Blob([Buffer.alloc((parseInt(process.env.MAX_FILE_SIZE_MB || '10', 10) + 1) * 1024 * 1024)], { type: 'application/pdf' }), 'big.pdf');
  r = await api('POST', `/projects/${project.id}/documents`, { token: emp, form: big });
  check('oversized upload rejected -> 400', r.status === 400, r);
  const dl = await api('GET', `/documents/${doc.id}/download`, { token: emp, raw: true });
  check('download returns the exact file content', dl.status === 200 && (await dl.text()) === content);
  r = await api('GET', `/documents?projectId=${project.id}`, { token: admin });
  check('document listed for project', r.body.data?.length === 1, r);
  r = await api('POST', '/auth/login', { body: ADMIN });
  const form2 = new FormData();
  form2.append('file', new Blob(['admin file'], { type: 'text/plain' }), 'admin.txt');
  const adminDoc = (await api('POST', `/projects/${project.id}/documents`, { token: admin, form: form2 })).body.data;
  r = await api('DELETE', `/documents/${adminDoc.id}`, { token: emp });
  check('employee cannot delete another user\'s document -> 403', r.status === 403, r);
  r = await api('DELETE', `/documents/${doc.id}`, { token: emp });
  check('employee can delete own document', r.status === 200, r);
  r = await api('DELETE', `/documents/${adminDoc.id}`, { token: admin });
  check('admin can delete any document', r.status === 200, r);

  console.log('\nArchive / restore');
  r = await api('PATCH', `/clients/${client.id}/archive`, { token: admin });
  check('archive client', r.body.data?.status === 'ARCHIVED', r);
  r = await api('POST', '/projects', { token: admin, body: { title: 'for archived', clientId: client.id } });
  check('project for archived client blocked -> 409', r.status === 409, r);
  r = await api('GET', `/clients?status=ARCHIVED&q=${RUN}`, { token: admin });
  check('filter archived clients', r.body.data?.some((c) => c.id === client.id), r);
  r = await api('PATCH', `/clients/${client.id}/restore`, { token: admin });
  check('restore client', r.body.data?.status === 'ACTIVE', r);

  console.log('\nDashboard (live data)');
  r = await api('GET', '/dashboard', { token: admin });
  const d = r.body.data;
  check('dashboard returns stats', r.status === 200 && d.stats.totalClients >= 2, r);
  check('active + archived = total clients', d.stats.activeClients + d.stats.archivedClients === d.stats.totalClients, d.stats);
  check('project status chart sums to all projects', d.charts.projectStatus.reduce((s, x) => s + x.count, 0) === (d.stats.activeProjects + d.stats.completedProjects + d.stats.onHoldProjects), d.charts.projectStatus);
  check('recent enquiries / projects present', d.recentEnquiries.length > 0 && d.recentProjects.length > 0);
  check('overdue project counted', d.stats.overdueProjects >= 1, d.stats);
  const before = d.stats.totalClients;
  await api('POST', '/clients', { token: admin, body: { companyName: `SMOKE Extra ${RUN}`, contactPerson: 'Z', email: `z.${RUN}@extra.test` } });
  r = await api('GET', '/dashboard', { token: admin });
  check('dashboard updates automatically after a new client', r.body.data.stats.totalClients === before + 1, r.body.data?.stats);

  console.log('\nReports');
  for (const type of ['clients', 'enquiries', 'projects', 'tasks', 'followups']) {
    r = await api('GET', `/reports/${type}?q=${RUN}`, { token: admin });
    check(`${type} report (json) has rows from the database`, r.status === 200 && r.body.data.total > 0, r.body?.data?.total);
  }
  const csv = await api('GET', `/reports/projects?format=csv&q=${RUN}`, { token: admin, raw: true });
  const csvText = await csv.text();
  check('projects CSV: headers + real project row', csv.status === 200 && csv.headers.get('content-type').includes('text/csv') && csvText.includes('Project,Client') && csvText.includes(`SMOKE Portal ${RUN}`), csvText.slice(0, 200));
  const pdf = await api('GET', `/reports/clients?format=pdf&q=${RUN}`, { token: admin, raw: true });
  const pdfBuf = Buffer.from(await pdf.arrayBuffer());
  check('clients PDF is a valid PDF', pdf.status === 200 && pdfBuf.subarray(0, 5).toString() === '%PDF-' && pdfBuf.length > 1500, pdfBuf.length);
  r = await api('GET', '/reports/unknown', { token: admin });
  check('unknown report type -> 404', r.status === 404, r);

  console.log('\nAdmin-only deletes');
  r = await api('DELETE', `/projects/${project.id}`, { token: emp });
  check('employee cannot delete projects -> 403', r.status === 403, r);
  r = await api('DELETE', `/projects/${project.id}`, { token: admin });
  check('admin deletes project (cascade)', r.status === 200, r);
  r = await api('GET', `/tasks?projectId=${project.id}`, { token: admin });
  check('tasks removed with project (no orphans)', r.body.data?.length === 0, r);
  r = await api('PUT', `/users/${empId}`, { token: admin, body: { isActive: false } });
  check('admin disables employee', r.status === 200 && r.body.data.isActive === false, r);
  r = await api('GET', '/clients', { token: emp });
  check('disabled user loses access immediately -> 401', r.status === 401, r);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('Smoke test crashed:', e);
  process.exit(1);
});
