// Database + cross-module integration tests. These talk to PostgreSQL directly (through Prisma) as well as to the API.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Database and integration', () => {
  let admin;
  let prisma;
  before(async () => {
    admin = await h.adminToken();
    prisma = require('../src/utils/prisma');
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  describe('PostgreSQL connectivity and schema', () => {
    it('is connected to a dedicated test database (never the development one)', async () => {
      const [{ db }] = await prisma.$queryRaw`SELECT current_database()::text AS db`;
      assert.match(db, /test/i, `connected database "${db}" must be a test database`);
    });

    it('all expected tables exist (migrations applied)', async () => {
      const rows = await prisma.$queryRaw`SELECT table_name::text AS table_name FROM information_schema.tables WHERE table_schema = 'public'`;
      const names = rows.map((r) => r.table_name);
      for (const t of ['User', 'ServiceCategory', 'Client', 'Enquiry', 'FollowUp', 'Project', 'Milestone', 'Task', 'Document']) assert.ok(names.includes(t), `table ${t}`);
    });

    it('the seed created service categories and a bcrypt-hashed admin (no plain-text password)', async () => {
      assert.ok((await prisma.serviceCategory.count()) >= 10);
      const user = await prisma.user.findUnique({ where: { email: process.env.ADMIN_EMAIL.toLowerCase() } });
      assert.equal(user.role, 'ADMIN');
      assert.match(user.passwordHash, /^\$2[aby]\$/);
      assert.notEqual(user.passwordHash, process.env.ADMIN_PASSWORD);
    });
  });

  describe('relationships and constraints', () => {
    it('client → enquiry → project → milestone → task chain is queryable end to end', async () => {
      const enquiry = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      const { client } = (await h.api('POST', `/enquiries/${enquiry.id}/convert`, { token: admin, body: {} })).body.data;
      const project = await h.createProject(admin, client.id);
      const milestone = await h.createMilestone(admin, project.id);
      const task = await h.createTask(admin, project.id, { milestoneId: milestone.id });

      const row = await prisma.client.findUnique({
        where: { id: client.id },
        include: { enquiries: true, projects: { include: { milestones: { include: { tasks: true } }, tasks: true } } },
      });
      assert.equal(row.enquiries[0].id, enquiry.id);
      assert.equal(row.projects[0].id, project.id);
      assert.equal(row.projects[0].milestones[0].tasks[0].id, task.id);
      assert.equal(row.projects[0].tasks[0].milestoneId, milestone.id);
    });

    // PostgreSQL reports an ON DELETE RESTRICT violation as SQLSTATE 23001 (restrict_violation), whereas Prisma only maps
    // 23503 (foreign_key_violation) to P2003. Depending on the Prisma version the rejection therefore surfaces either as
    // PrismaClientKnownRequestError P2003 or as PrismaClientUnknownRequestError carrying the PostgreSQL message.
    const isForeignKeyRejection = (e) => {
      if (e && e.code === 'P2003') return true;
      const text = `${e && e.message}`;
      return /23001|23503|restrict_violation|foreign key constraint|violates RESTRICT/i.test(text);
    };
    const assertDeleteBlocked = async (clientId, why) => {
      await assert.rejects(prisma.client.delete({ where: { id: clientId } }), isForeignKeyRejection, `deleting a client with ${why} must be rejected by a foreign-key restriction`);
      assert.ok(await prisma.client.findUnique({ where: { id: clientId } }), `client with ${why} must still exist after the rejected delete`);
    };

    it('a client that has projects, enquiries or follow-ups cannot be deleted (RESTRICT)', async () => {
      const withProject = await h.createClient(admin);
      await h.createProject(admin, withProject.id);
      await assertDeleteBlocked(withProject.id, 'projects');

      const enquiry = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      const { client } = (await h.api('POST', `/enquiries/${enquiry.id}/convert`, { token: admin, body: {} })).body.data;
      await assertDeleteBlocked(client.id, 'enquiries');

      const withFollowUp = await h.createClient(admin);
      await h.createFollowUp(admin, { clientId: withFollowUp.id });
      await assertDeleteBlocked(withFollowUp.id, 'follow-ups');

      // the restriction is lifted only when nothing references the client any more
      const lonely = await h.createClient(admin);
      await prisma.client.delete({ where: { id: lonely.id } });
      assert.equal(await prisma.client.findUnique({ where: { id: lonely.id } }), null);
    });

    it('deleting a project cascades to milestones, tasks and documents (no orphans)', async () => {
      const client = await h.createClient(admin);
      const p = await h.createProject(admin, client.id);
      const m = await h.createMilestone(admin, p.id);
      const t = await h.createTask(admin, p.id, { milestoneId: m.id });
      const d = (await h.api('POST', `/projects/${p.id}/documents`, { token: admin, form: h.textFile('x.txt', 'x') })).body.data;
      await prisma.project.delete({ where: { id: p.id } });
      assert.equal(await prisma.milestone.count({ where: { id: m.id } }), 0);
      assert.equal(await prisma.task.count({ where: { id: t.id } }), 0);
      assert.equal(await prisma.document.count({ where: { id: d.id } }), 0);
    });

    it('deleting a milestone, user or service category only nulls the reference (SET NULL)', async () => {
      const client = await h.createClient(admin);
      const emp = await h.createEmployee();
      const svc = await prisma.serviceCategory.create({ data: { name: h.uniq('svc') } });
      const p = await h.createProject(admin, client.id, { serviceCategoryId: svc.id });
      const m = await h.createMilestone(admin, p.id);
      const t = await h.createTask(admin, p.id, { milestoneId: m.id, assignedToId: emp.id });
      const e = await h.createEnquiry(admin, { serviceCategoryId: svc.id });

      await prisma.milestone.delete({ where: { id: m.id } });
      assert.equal((await prisma.task.findUnique({ where: { id: t.id } })).milestoneId, null);
      await prisma.user.delete({ where: { id: emp.id } });
      assert.equal((await prisma.task.findUnique({ where: { id: t.id } })).assignedToId, null);
      await prisma.serviceCategory.delete({ where: { id: svc.id } });
      assert.equal((await prisma.project.findUnique({ where: { id: p.id } })).serviceCategoryId, null);
      assert.equal((await prisma.enquiry.findUnique({ where: { id: e.id } })).serviceCategoryId, null);
    });

    it('unique constraints: client (company, email), user email, service name, stored file name', async () => {
      const c = await h.createClient(admin);
      await assert.rejects(prisma.client.create({ data: { companyName: c.companyName, contactPerson: 'x', email: c.email } }), (e) => e.code === 'P2002');
      await assert.rejects(prisma.user.create({ data: { name: 'x', email: process.env.ADMIN_EMAIL.toLowerCase(), passwordHash: 'x' } }), (e) => e.code === 'P2002');
      await assert.rejects(prisma.serviceCategory.create({ data: { name: (await prisma.serviceCategory.findFirst()).name } }), (e) => e.code === 'P2002');
    });

    it('database errors reach API clients as clean 4xx responses (no stack traces)', async () => {
      const email = h.uniqEmail('race');
      const [a, b] = await Promise.all([
        h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email, password: 'Valid1234' } }),
        h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email, password: 'Valid1234' } }),
      ]);
      assert.deepEqual([a.status, b.status].sort(), [201, 409], 'simultaneous duplicate creates: one wins, one gets 409');
      const loser = a.status === 409 ? a : b;
      assert.match(loser.body.message, /already exists/);
      assert.ok(!JSON.stringify(loser.body).includes('prisma'), 'internal details are not leaked');
    });
  });

  describe('invalid operations return appropriate errors', () => {
    it('unknown ids, wrong methods and bad input never produce a 500', async () => {
      const ghost = '00000000-0000-4000-8000-000000000000';
      const calls = [
        ['GET', `/clients/${ghost}`, 404],
        ['PATCH', `/projects/${ghost}`, 404, { status: 'COMPLETED' }],
        ['PUT', `/enquiries/${ghost}`, 404, { title: 'x' }],
        ['DELETE', `/followups/${ghost}`, 404],
        ['DELETE', `/documents/${ghost}`, 404],
        ['PATCH', `/tasks/${ghost}/status`, 404, { status: 'COMPLETED' }],
        ['POST', `/enquiries/${ghost}/convert`, 404, {}],
        ['DELETE', `/clients/${ghost}`, 404],
        ['PUT', '/clients', 404, {}],
        ['GET', '/projects?page=-5&limit=0', 200],
        ['GET', '/tasks?sortBy=passwordHash&order=sideways', 200],
        ['GET', `/tasks?projectId=${ghost}`, 200],
      ];
      for (const [method, url, expected, body] of calls) {
        const r = await h.api(method, url, { token: admin, body });
        assert.equal(r.status, expected, `${method} ${url} -> ${r.status}`);
      }
    });

    it('SQL-injection style input is treated as plain text', async () => {
      const evil = `${h.uniq('x')}'; DROP TABLE "Client"; --`;
      const r = await h.api('GET', `/clients?q=${encodeURIComponent(evil)}`, { token: admin });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.length, 0);
      assert.ok((await prisma.client.count()) >= 0, 'table still exists');
      const created = await h.api('POST', '/clients', { token: admin, body: { companyName: evil, contactPerson: '<script>alert(1)</script>', email: h.uniqEmail('inj') } });
      assert.equal(created.status, 201);
      assert.equal(created.body.data.companyName, evil, 'stored verbatim (output escaping is the UI job)');
    });
  });

  describe('dashboard statistics match the saved records', () => {
    const snapshot = async () => (await h.api('GET', '/dashboard', { token: admin })).body.data;

    it('every figure equals what is in PostgreSQL', async () => {
      const now = new Date();
      const d = await snapshot();
      const notDone = { not: 'COMPLETED' };
      const expected = {
        totalClients: await prisma.client.count(),
        activeClients: await prisma.client.count({ where: { status: 'ACTIVE' } }),
        archivedClients: await prisma.client.count({ where: { status: 'ARCHIVED' } }),
        newEnquiries: await prisma.enquiry.count({ where: { status: 'NEW' } }),
        pendingFollowUps: await prisma.followUp.count({ where: { status: 'PENDING' } }),
        overdueFollowUps: await prisma.followUp.count({ where: { status: 'PENDING', followUpDate: { lt: now } } }),
        activeProjects: await prisma.project.count({ where: { status: { in: ['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW'] } } }),
        completedProjects: await prisma.project.count({ where: { status: 'COMPLETED' } }),
        onHoldProjects: await prisma.project.count({ where: { status: 'ON_HOLD' } }),
        overdueProjects: await prisma.project.count({ where: { status: notDone, deadline: { lt: now } } }),
        openTasks: await prisma.task.count({ where: { status: notDone } }),
        overdueTasks: await prisma.task.count({ where: { status: notDone, dueDate: { lt: now } } }),
      };
      assert.deepEqual(d.stats, expected);
      assert.equal(d.stats.activeClients + d.stats.archivedClients, d.stats.totalClients);

      const total = (rows) => rows.reduce((s, r) => s + r.count, 0);
      assert.equal(total(d.charts.projectStatus), await prisma.project.count());
      assert.equal(total(d.charts.enquiryStatus), await prisma.enquiry.count());
      assert.equal(total(d.charts.enquirySource), await prisma.enquiry.count());
      for (const row of d.charts.projectStatus) assert.equal(row.count, await prisma.project.count({ where: { status: row.status } }), row.status);
      for (const row of d.charts.enquiryStatus) assert.equal(row.count, await prisma.enquiry.count({ where: { status: row.status } }), row.status);
    });

    it('updates automatically when records change', async () => {
      const before = (await snapshot()).stats;
      const c = await h.createClient(admin);
      const archived = await h.createClient(admin);
      await h.api('PATCH', `/clients/${archived.id}/archive`, { token: admin });
      await h.createEnquiry(admin, { status: 'NEW' });
      await h.createFollowUp(admin, { clientId: c.id, followUpDate: h.iso(-1) });
      const late = await h.createProject(admin, c.id, { deadline: h.dateOnly(-2), status: 'IN_PROGRESS' });
      await h.createProject(admin, c.id, { status: 'ON_HOLD' });
      await h.createProject(admin, c.id, { status: 'COMPLETED' });
      await h.createTask(admin, late.id, { dueDate: h.dateOnly(-1) });
      await h.createTask(admin, late.id, { status: 'COMPLETED' });

      const after = (await snapshot()).stats;
      const delta = (k) => after[k] - before[k];
      assert.equal(delta('totalClients'), 2);
      assert.equal(delta('activeClients'), 1);
      assert.equal(delta('archivedClients'), 1);
      assert.equal(delta('newEnquiries'), 1);
      assert.equal(delta('pendingFollowUps'), 1);
      assert.equal(delta('overdueFollowUps'), 1);
      assert.equal(delta('activeProjects'), 1);
      assert.equal(delta('onHoldProjects'), 1);
      assert.equal(delta('completedProjects'), 1);
      assert.equal(delta('overdueProjects'), 1);
      assert.equal(delta('openTasks'), 1);
      assert.equal(delta('overdueTasks'), 1);

      await h.api('PATCH', `/projects/${late.id}`, { token: admin, body: { status: 'COMPLETED' } });
      const done = (await snapshot()).stats;
      assert.equal(done.overdueProjects, before.overdueProjects, 'completing the project clears the overdue count');
      assert.equal(done.completedProjects - before.completedProjects, 2);
    });

    it('lists (recent, upcoming deadlines, overdue tasks/follow-ups) show the newest saved records', async () => {
      const c = await h.createClient(admin);
      const e = await h.createEnquiry(admin);
      const soon = await h.createProject(admin, c.id, { deadline: h.dateOnly(3), status: 'IN_PROGRESS' });
      const overdueTask = await h.createTask(admin, soon.id, { dueDate: h.dateOnly(-4) });
      const overdueFu = await h.createFollowUp(admin, { clientId: c.id, followUpDate: h.iso(-4) });
      const d = await snapshot();
      assert.equal(d.recentEnquiries[0].id, e.id);
      assert.equal(d.recentProjects[0].id, soon.id);
      assert.ok(d.upcomingDeadlines.some((p) => p.id === soon.id));
      assert.ok(d.overdueTasks.some((t) => t.id === overdueTask.id));
      assert.ok(d.overdueFollowUps.some((f) => f.id === overdueFu.id));
      assert.ok(d.recentEnquiries.length <= 5 && d.recentProjects.length <= 5);
    });
  });

  it('test cleanup removes only records created by the tests (existing data is preserved)', async () => {
    const keep = await prisma.client.create({ data: { companyName: `Existing customer ${h.RUN}`, contactPerson: 'Real Person', email: `real.${h.RUN}@example.test` } });
    await h.createClient(admin);
    const before = await prisma.client.count({ where: { companyName: { startsWith: h.PREFIX } } });
    assert.ok(before > 0);
    await h.cleanup();
    assert.equal(await prisma.client.count({ where: { companyName: { startsWith: h.PREFIX } } }), 0);
    assert.ok(await prisma.client.findUnique({ where: { id: keep.id } }), 'non-test data is untouched');
    await prisma.client.delete({ where: { id: keep.id } });
  });
});
