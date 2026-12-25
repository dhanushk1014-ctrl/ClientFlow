const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Milestones and tasks', () => {
  let admin;
  let emp;
  let client;
  before(async () => {
    admin = await h.adminToken();
    emp = await h.createEmployee();
    client = await h.createClient(admin);
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  const project = (o) => h.createProject(admin, client.id, o);
  const getProject = async (id) => (await h.api('GET', `/projects/${id}`, { token: admin })).body.data;

  describe('milestones', () => {
    it('creates, validates, lists and edits milestones', async () => {
      const p = await project();
      const r = await h.api('POST', `/projects/${p.id}/milestones`, { token: emp.token, body: { title: 'Design', description: 'UI mockups', dueDate: h.dateOnly(10) } });
      assert.equal(r.status, 201);
      assert.equal(r.body.data.status, 'PENDING');
      assert.equal(r.body.data.projectId, p.id);

      assert.equal((await h.api('POST', `/projects/${p.id}/milestones`, { token: admin, body: {} })).status, 400);
      assert.equal((await h.api('POST', `/projects/${p.id}/milestones`, { token: admin, body: { title: 'x', status: 'DONE' } })).status, 400);
      assert.equal((await h.api('POST', '/projects/00000000-0000-4000-8000-000000000000/milestones', { token: admin, body: { title: 'x' } })).status, 404);

      const list = await h.api('GET', `/projects/${p.id}/milestones`, { token: admin });
      assert.equal(list.body.data.length, 1);
      assert.deepEqual(list.body.data[0].progress, { total: 0, completed: 0, percent: 0 });

      const upd = await h.api('PUT', `/milestones/${r.body.data.id}`, { token: admin, body: { title: 'Design v2', status: 'IN_PROGRESS' } });
      assert.equal(upd.status, 200);
      assert.equal(upd.body.data.title, 'Design v2');
      assert.equal((await h.api('PUT', '/milestones/00000000-0000-4000-8000-000000000000', { token: admin, body: { title: 'x' } })).status, 404);
    });

    it('/milestones lists across projects, filterable by project and status, with overdue flags', async () => {
      const p = await project();
      const late = await h.createMilestone(admin, p.id, { dueDate: h.dateOnly(-2) });
      await h.createMilestone(admin, p.id, { dueDate: h.dateOnly(9), status: 'COMPLETED' });
      const all = await h.api('GET', `/milestones?projectId=${p.id}`, { token: admin });
      assert.equal(all.body.data.length, 2);
      assert.equal(all.body.data.find((m) => m.id === late.id).isOverdue, true);
      const done = await h.api('GET', `/milestones?projectId=${p.id}&status=COMPLETED`, { token: admin });
      assert.equal(done.body.data.length, 1);
      assert.equal(done.body.data[0].isOverdue, false);
    });

    it('deleting a milestone keeps its tasks (milestone link cleared)', async () => {
      const p = await project();
      const m = await h.createMilestone(admin, p.id);
      const t = await h.createTask(admin, p.id, { milestoneId: m.id });
      assert.equal((await h.api('DELETE', `/milestones/${m.id}`, { token: admin })).status, 200);
      const after = await h.api('GET', `/tasks/${t.id}`, { token: admin });
      assert.equal(after.status, 200);
      assert.equal(after.body.data.milestoneId, null);
    });
  });

  describe('tasks', () => {
    it('creates tasks (with defaults) under a project and under a milestone', async () => {
      const p = await project();
      const m = await h.createMilestone(admin, p.id);
      const plain = await h.api('POST', '/tasks', { token: emp.token, body: { projectId: p.id, title: 'Plain task' } });
      assert.equal(plain.status, 201);
      assert.equal(plain.body.data.status, 'TODO');
      assert.equal(plain.body.data.priority, 'MEDIUM');
      assert.equal(plain.body.data.milestoneId, null);
      const full = await h.api('POST', '/tasks', { token: emp.token, body: { projectId: p.id, milestoneId: m.id, title: 'Full task', assignedToId: emp.id, dueDate: h.dateOnly(4), priority: 'HIGH', description: 'Details' } });
      assert.equal(full.status, 201);
      assert.equal(full.body.data.milestone.id, m.id);
      assert.equal(full.body.data.assignedTo.id, emp.id);
    });

    it('validates tasks: required fields, enums, project/milestone/assignee relationships', async () => {
      const p = await project();
      const other = await project();
      const foreignMilestone = await h.createMilestone(admin, other.id);
      const post = (body) => h.api('POST', '/tasks', { token: admin, body });
      assert.equal((await post({})).status, 400);
      assert.equal((await post({ projectId: p.id })).status, 400, 'title required');
      assert.equal((await post({ projectId: p.id, title: 't', priority: 'MEGA' })).status, 400);
      assert.equal((await post({ projectId: p.id, title: 't', status: 'DONE' })).status, 400);
      assert.equal((await post({ projectId: '00000000-0000-4000-8000-000000000000', title: 't' })).status, 404);
      const wrongMs = await post({ projectId: p.id, title: 't', milestoneId: foreignMilestone.id });
      assert.equal(wrongMs.status, 400, 'milestone must belong to the same project');
      assert.equal((await post({ projectId: p.id, title: 't', assignedToId: '00000000-0000-4000-8000-000000000000' })).status, 400);
      const disabled = await h.createEmployee();
      await h.api('PUT', `/users/${disabled.id}`, { token: admin, body: { isActive: false } });
      assert.equal((await post({ projectId: p.id, title: 't', assignedToId: disabled.id })).status, 400, 'cannot assign to a disabled user');
    });

    it('updates a task and keeps completedAt consistent with its status', async () => {
      const p = await project();
      const t = await h.createTask(admin, p.id);
      const r = await h.api('PUT', `/tasks/${t.id}`, { token: emp.token, body: { title: 'Renamed task', priority: 'CRITICAL', dueDate: h.dateOnly(3), assignedToId: emp.id } });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.title, 'Renamed task');
      assert.equal(r.body.data.priority, 'CRITICAL');
      assert.equal(r.body.data.assignedTo.id, emp.id);
      assert.equal(r.body.data.status, 'TODO');

      const prisma = require('../src/utils/prisma');
      await h.api('PUT', `/tasks/${t.id}`, { token: admin, body: { status: 'COMPLETED' } });
      assert.ok((await prisma.task.findUnique({ where: { id: t.id } })).completedAt);
      await h.api('PUT', `/tasks/${t.id}`, { token: admin, body: { status: 'IN_PROGRESS' } });
      assert.equal((await prisma.task.findUnique({ where: { id: t.id } })).completedAt, null);
      assert.equal((await h.api('PUT', '/tasks/00000000-0000-4000-8000-000000000000', { token: admin, body: { title: 'x' } })).status, 404);
    });

    it('moving a task between milestones keeps both milestones consistent', async () => {
      const p = await project();
      const m1 = await h.createMilestone(admin, p.id);
      const m2 = await h.createMilestone(admin, p.id);
      const t = await h.createTask(admin, p.id, { milestoneId: m1.id, status: 'COMPLETED' });
      const ms = async (id) => (await h.api('GET', `/projects/${p.id}/milestones`, { token: admin })).body.data.find((m) => m.id === id);
      assert.equal((await ms(m1.id)).status, 'COMPLETED');
      await h.api('PUT', `/tasks/${t.id}`, { token: admin, body: { milestoneId: m2.id } });
      assert.equal((await ms(m2.id)).status, 'COMPLETED');
      assert.equal((await ms(m1.id)).progress.total, 0);
    });

    it('completing tasks recalculates project and milestone progress', async () => {
      const p = await project();
      const m = await h.createMilestone(admin, p.id);
      const t1 = await h.createTask(admin, p.id, { milestoneId: m.id });
      const t2 = await h.createTask(admin, p.id, { milestoneId: m.id });
      const t3 = await h.createTask(admin, p.id);
      const t4 = await h.createTask(admin, p.id);
      assert.deepEqual((await getProject(p.id)).progress, { total: 4, completed: 0, percent: 0 });

      const done = await h.api('PATCH', `/tasks/${t1.id}/status`, { token: emp.token, body: { status: 'COMPLETED' } });
      assert.equal(done.status, 200);
      assert.equal(done.body.data.status, 'COMPLETED');
      let pr = await getProject(p.id);
      assert.deepEqual(pr.progress, { total: 4, completed: 1, percent: 25 });
      assert.equal(pr.milestones[0].progress.percent, 50);
      assert.equal(pr.milestones[0].status, 'IN_PROGRESS');
      assert.equal(pr.status, 'IN_PROGRESS', 'a PLANNING project moves to IN_PROGRESS once work starts');

      await h.api('PATCH', `/tasks/${t2.id}/status`, { token: admin, body: { status: 'COMPLETED' } });
      pr = await getProject(p.id);
      assert.equal(pr.milestones[0].status, 'COMPLETED');
      assert.equal(pr.milestones[0].progress.percent, 100);
      assert.equal(pr.progress.percent, 50);

      await h.api('PATCH', `/tasks/${t3.id}/status`, { token: admin, body: { status: 'COMPLETED' } });
      await h.api('PATCH', `/tasks/${t4.id}/status`, { token: admin, body: { status: 'COMPLETED' } });
      assert.equal((await getProject(p.id)).progress.percent, 100);

      await h.api('PATCH', `/tasks/${t1.id}/status`, { token: admin, body: { status: 'TODO' } });
      pr = await getProject(p.id);
      assert.equal(pr.progress.percent, 75, 'reopening a task lowers progress');
      assert.equal(pr.milestones[0].status, 'IN_PROGRESS');

      assert.equal((await h.api('PATCH', `/tasks/${t1.id}/status`, { token: admin, body: { status: 'FINISHED' } })).status, 400);
      assert.equal((await h.api('PATCH', '/tasks/00000000-0000-4000-8000-000000000000/status', { token: admin, body: { status: 'TODO' } })).status, 404);
    });

    it('does not move a ON_HOLD / COMPLETED project back to IN_PROGRESS when a task starts', async () => {
      const p = await project({ status: 'ON_HOLD' });
      const t = await h.createTask(admin, p.id);
      await h.api('PATCH', `/tasks/${t.id}/status`, { token: admin, body: { status: 'IN_PROGRESS' } });
      assert.equal((await getProject(p.id)).status, 'ON_HOLD');
    });

    it('deleting a task recalculates progress', async () => {
      const p = await project();
      const a = await h.createTask(admin, p.id, { status: 'COMPLETED' });
      const b = await h.createTask(admin, p.id);
      assert.equal((await getProject(p.id)).progress.percent, 50);
      assert.equal((await h.api('DELETE', `/tasks/${b.id}`, { token: admin })).status, 200);
      assert.deepEqual((await getProject(p.id)).progress, { total: 1, completed: 1, percent: 100 });
      assert.equal((await h.api('GET', `/tasks/${a.id}`, { token: admin })).status, 200);
    });

    it('flags overdue tasks and drops the flag once they are completed', async () => {
      const p = await project();
      const late = await h.createTask(admin, p.id, { dueDate: h.dateOnly(-2) });
      const fine = await h.createTask(admin, p.id, { dueDate: h.dateOnly(5) });
      const noDue = await h.createTask(admin, p.id);
      const finishedLate = await h.createTask(admin, p.id, { dueDate: h.dateOnly(-9), status: 'COMPLETED' });

      const overdue = await h.api('GET', `/tasks?projectId=${p.id}&overdue=true`, { token: admin });
      assert.deepEqual(overdue.body.data.map((t) => t.id), [late.id]);
      assert.equal(overdue.body.data[0].isOverdue, true);

      const all = await h.api('GET', `/tasks?projectId=${p.id}`, { token: admin });
      const by = Object.fromEntries(all.body.data.map((t) => [t.id, t]));
      assert.equal(by[fine.id].isOverdue, false);
      assert.equal(by[noDue.id].isOverdue, false);
      assert.equal(by[finishedLate.id].isOverdue, false);

      await h.api('PATCH', `/tasks/${late.id}/status`, { token: admin, body: { status: 'COMPLETED' } });
      assert.equal((await h.api('GET', `/tasks?projectId=${p.id}&overdue=true`, { token: admin })).body.data.length, 0);
    });

    it('filters tasks by status, priority, assignee, "mine", due-date range and text', async () => {
      const p = await project();
      const mine = await h.createTask(admin, p.id, { title: h.uniq('mine'), assignedToId: emp.id, priority: 'HIGH', dueDate: h.dateOnly(3) });
      const other = await h.createTask(admin, p.id, { title: h.uniq('other'), priority: 'LOW', status: 'IN_PROGRESS', dueDate: h.dateOnly(40) });
      const ids = async (qs, token = admin) => (await h.api('GET', `/tasks?projectId=${p.id}&${qs}`, { token })).body.data.map((t) => t.id).sort();

      assert.deepEqual(await ids('status=IN_PROGRESS'), [other.id]);
      assert.deepEqual(await ids('status=TODO,IN_PROGRESS'), [mine.id, other.id].sort());
      assert.deepEqual(await ids('priority=HIGH'), [mine.id]);
      assert.deepEqual(await ids(`assignedToId=${emp.id}`), [mine.id]);
      assert.deepEqual(await ids('mine=true', emp.token), [mine.id]);
      assert.deepEqual(await ids('mine=true'), [], 'admin has no tasks assigned');
      assert.deepEqual(await ids(`from=${h.dateOnly(0)}&to=${h.dateOnly(10)}`), [mine.id]);
      assert.deepEqual(await ids(`q=${encodeURIComponent(other.title)}`), [other.id]);
      assert.equal((await h.api('GET', '/tasks?status=NOPE', { token: admin })).status, 400);
    });

    it('lists pending (not completed) tasks and paginates', async () => {
      const p = await project();
      for (let i = 0; i < 3; i++) await h.createTask(admin, p.id);
      await h.createTask(admin, p.id, { status: 'COMPLETED' });
      const pending = await h.api('GET', `/tasks?projectId=${p.id}&status=TODO,IN_PROGRESS&limit=2`, { token: admin });
      assert.equal(pending.body.meta.total, 3);
      assert.equal(pending.body.data.length, 2);
      assert.equal(pending.body.meta.totalPages, 2);
    });
  });
});
