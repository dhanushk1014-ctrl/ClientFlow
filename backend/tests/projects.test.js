const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Projects', () => {
  let admin;
  let client;
  let service;
  before(async () => {
    admin = await h.adminToken();
    client = await h.createClient(admin);
    service = (await h.api('GET', '/services', { token: admin })).body.data[0];
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  it('creates a project linked to a client with defaults', async () => {
    const r = await h.api('POST', '/projects', { token: admin, body: { title: h.uniq('Portal'), clientId: client.id, serviceCategoryId: service.id, scope: 'Phase 1', startDate: h.dateOnly(0), deadline: h.dateOnly(30), budget: 150000.5 } });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.status, 'PLANNING');
    assert.equal(r.body.data.priority, 'MEDIUM');
    assert.equal(r.body.data.client.id, client.id);
    assert.equal(r.body.data.serviceCategory.id, service.id);
    assert.equal(Number(r.body.data.budget), 150000.5);
  });

  it('validates input', async () => {
    const t = (body) => h.api('POST', '/projects', { token: admin, body });
    assert.equal((await t({})).status, 400);
    assert.equal((await t({ title: h.uniq('p') })).status, 400, 'client is required');
    assert.equal((await t({ title: h.uniq('p'), clientId: 'abc' })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: client.id, priority: 'URGENT' })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: client.id, status: 'DONE' })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: client.id, budget: -5 })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: client.id, budget: 'lots' })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: client.id, deadline: 'soon' })).status, 400);
    assert.equal((await t({ title: h.uniq('p'), clientId: '00000000-0000-4000-8000-000000000000' })).status, 404);
  });

  it('validates deadlines: a deadline before the start date is rejected on create and update', async () => {
    const bad = await h.api('POST', '/projects', { token: admin, body: { title: h.uniq('Dates'), clientId: client.id, startDate: h.dateOnly(10), deadline: h.dateOnly(2) } });
    assert.equal(bad.status, 400);
    assert.match(bad.body.message, /deadline/i);

    const p = await h.createProject(admin, client.id, { startDate: h.dateOnly(0), deadline: h.dateOnly(10) });
    const upd = await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { deadline: h.dateOnly(-5) } });
    assert.equal(upd.status, 400, 'new deadline is compared with the stored start date');
    const same = await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { deadline: h.dateOnly(0) } });
    assert.equal(same.status, 200, 'deadline equal to the start date is allowed');
    const cleared = await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { deadline: null } });
    assert.equal(cleared.body.data.deadline, null);
  });

  it('does not allow projects for archived clients (409) until the client is restored', async () => {
    const c = await h.createClient(admin);
    await h.api('PATCH', `/clients/${c.id}/archive`, { token: admin });
    const r = await h.api('POST', '/projects', { token: admin, body: { title: h.uniq('Blocked'), clientId: c.id } });
    assert.equal(r.status, 409);
    await h.api('PATCH', `/clients/${c.id}/restore`, { token: admin });
    assert.equal((await h.api('POST', '/projects', { token: admin, body: { title: h.uniq('Allowed'), clientId: c.id } })).status, 201);
  });

  it('retrieves a project with milestones, tasks, documents and progress', async () => {
    const p = await h.createProject(admin, client.id);
    const r = await h.api('GET', `/projects/${p.id}`, { token: admin });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.progress, { total: 0, completed: 0, percent: 0 });
    for (const k of ['milestones', 'tasks', 'documents']) assert.ok(Array.isArray(r.body.data[k]));
    assert.equal(r.body.data.client.id, client.id);
    assert.equal((await h.api('GET', '/projects/00000000-0000-4000-8000-000000000000', { token: admin })).status, 404);
  });

  it('lists projects with progress and overdue flags', async () => {
    const c = await h.createClient(admin);
    const overdue = await h.createProject(admin, c.id, { deadline: h.dateOnly(-3) });
    const onTime = await h.createProject(admin, c.id, { deadline: h.dateOnly(20) });
    const finishedLate = await h.createProject(admin, c.id, { deadline: h.dateOnly(-3), status: 'COMPLETED' });
    const r = await h.api('GET', `/projects?clientId=${c.id}&limit=50`, { token: admin });
    const by = Object.fromEntries(r.body.data.map((p) => [p.id, p]));
    assert.equal(by[overdue.id].isOverdue, true);
    assert.equal(by[onTime.id].isOverdue, false);
    assert.equal(by[finishedLate.id].isOverdue, false, 'completed projects are never overdue');
    assert.ok(by[onTime.id].progress && 'percent' in by[onTime.id].progress);
    const only = await h.api('GET', `/projects?clientId=${c.id}&overdue=true`, { token: admin });
    assert.deepEqual(only.body.data.map((p) => p.id), [overdue.id]);
  });

  it('updates a project and changes status / priority (PUT and PATCH)', async () => {
    const p = await h.createProject(admin, client.id);
    const put = await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { title: 'Renamed project', scope: 'New scope' } });
    assert.equal(put.status, 200);
    assert.equal(put.body.data.title, 'Renamed project');
    assert.equal(put.body.data.status, 'PLANNING', 'partial update keeps status');

    for (const status of ['IN_PROGRESS', 'UNDER_REVIEW', 'ON_HOLD', 'COMPLETED']) {
      const r = await h.api('PATCH', `/projects/${p.id}`, { token: admin, body: { status } });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.status, status);
    }
    const prio = await h.api('PATCH', `/projects/${p.id}`, { token: admin, body: { priority: 'CRITICAL' } });
    assert.equal(prio.body.data.priority, 'CRITICAL');
    assert.equal(prio.body.data.status, 'COMPLETED');
  });

  it('records completedAt on completion and clears it when re-opened', async () => {
    const prisma = require('../src/utils/prisma');
    const p = await h.createProject(admin, client.id);
    await h.api('PATCH', `/projects/${p.id}`, { token: admin, body: { status: 'COMPLETED' } });
    assert.ok((await prisma.project.findUnique({ where: { id: p.id } })).completedAt);
    await h.api('PATCH', `/projects/${p.id}`, { token: admin, body: { status: 'IN_PROGRESS' } });
    assert.equal((await prisma.project.findUnique({ where: { id: p.id } })).completedAt, null);
  });

  it('can move a project to another active client but not to a missing one', async () => {
    const other = await h.createClient(admin);
    const p = await h.createProject(admin, client.id);
    const moved = await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { clientId: other.id } });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.data.client.id, other.id);
    assert.equal((await h.api('PUT', `/projects/${p.id}`, { token: admin, body: { clientId: '00000000-0000-4000-8000-000000000000' } })).status, 404);
  });

  it('filters by client, service, priority, status (including lists), search text and deadline range', async () => {
    const c = await h.createClient(admin);
    const a = await h.createProject(admin, c.id, { priority: 'HIGH', status: 'IN_PROGRESS', serviceCategoryId: service.id, deadline: h.dateOnly(5) });
    const b = await h.createProject(admin, c.id, { priority: 'LOW', status: 'ON_HOLD', deadline: h.dateOnly(60) });
    const ids = async (qs) => (await h.api('GET', `/projects?clientId=${c.id}&${qs}`, { token: admin })).body.data.map((p) => p.id).sort();

    assert.deepEqual(await ids(''), [a.id, b.id].sort());
    assert.deepEqual(await ids('status=IN_PROGRESS'), [a.id]);
    assert.deepEqual(await ids('status=IN_PROGRESS,ON_HOLD'), [a.id, b.id].sort());
    assert.deepEqual(await ids('priority=LOW'), [b.id]);
    assert.deepEqual(await ids('status=ON_HOLD&priority=LOW'), [b.id]);
    assert.deepEqual(await ids('status=ON_HOLD&priority=HIGH'), []);
    assert.deepEqual(await ids(`serviceCategoryId=${service.id}`), [a.id]);
    assert.deepEqual(await ids(`from=${h.dateOnly(0)}&to=${h.dateOnly(10)}`), [a.id]);
    assert.deepEqual(await ids(`q=${encodeURIComponent(c.companyName)}`), [a.id, b.id].sort(), 'search also matches the client name');
    assert.equal((await h.api('GET', '/projects?priority=NOPE', { token: admin })).status, 400);
  });

  it('projects options endpoint lists id, title and client', async () => {
    const p = await h.createProject(admin, client.id);
    const r = await h.api('GET', '/projects/options', { token: admin });
    const found = r.body.data.find((x) => x.id === p.id);
    assert.equal(found.client.id, client.id);
  });

  it('only admins may delete projects; deletion cascades to milestones and tasks', async () => {
    const prisma = require('../src/utils/prisma');
    const emp = await h.createEmployee();
    const p = await h.createProject(admin, client.id);
    const m = await h.createMilestone(admin, p.id);
    const t = await h.createTask(admin, p.id, { milestoneId: m.id });
    assert.equal((await h.api('DELETE', `/projects/${p.id}`, { token: emp.token })).status, 403);
    assert.equal((await h.api('DELETE', `/projects/${p.id}`, { token: admin })).status, 200);
    assert.equal(await prisma.milestone.count({ where: { id: m.id } }), 0);
    assert.equal(await prisma.task.count({ where: { id: t.id } }), 0);
    assert.equal((await h.api('DELETE', `/projects/${p.id}`, { token: admin })).status, 404);
  });
});
