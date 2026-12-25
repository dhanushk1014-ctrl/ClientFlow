const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./support/helpers');

describe('Authentication', () => {
  let admin;
  before(async () => {
    admin = await h.adminToken();
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  it('health endpoint is public', async () => {
    const r = await h.api('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'ok');
  });

  it('admin logs in with valid credentials and receives a JWT + safe user object', async () => {
    const r = await h.api('POST', '/auth/login', { body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
    assert.equal(r.status, 200);
    assert.ok(r.body.token.split('.').length === 3, 'token is a JWT');
    assert.equal(r.body.user.role, 'ADMIN');
    assert.equal(r.body.user.email, process.env.ADMIN_EMAIL.toLowerCase());
    assert.ok(!JSON.stringify(r.body).includes('passwordHash'), 'password hash must never be returned');
  });

  it('login email is case-insensitive', async () => {
    const r = await h.api('POST', '/auth/login', { body: { email: process.env.ADMIN_EMAIL.toUpperCase(), password: process.env.ADMIN_PASSWORD } });
    assert.equal(r.status, 200);
  });

  it('rejects a wrong password with 401', async () => {
    const r = await h.api('POST', '/auth/login', { body: { email: process.env.ADMIN_EMAIL, password: 'definitely-wrong-1' } });
    assert.equal(r.status, 401);
    assert.equal(r.body.message, 'Invalid email or password');
  });

  it('rejects an unknown email with the same generic 401 (no account enumeration)', async () => {
    const r = await h.api('POST', '/auth/login', { body: { email: h.uniqEmail('ghost'), password: 'whatever123' } });
    assert.equal(r.status, 401);
    assert.equal(r.body.message, 'Invalid email or password');
  });

  it('rejects missing credentials with 400 and field details', async () => {
    const empty = await h.api('POST', '/auth/login', { body: {} });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.code, 'VALIDATION_ERROR');
    const fields = empty.body.details.map((d) => d.field);
    assert.ok(fields.includes('email') && fields.includes('password'));
    const noPassword = await h.api('POST', '/auth/login', { body: { email: process.env.ADMIN_EMAIL } });
    assert.equal(noPassword.status, 400);
    const noBody = await h.api('POST', '/auth/login');
    assert.equal(noBody.status, 400);
  });

  it('rejects a malformed email with 400', async () => {
    const r = await h.api('POST', '/auth/login', { body: { email: 'not-an-email', password: 'x' } });
    assert.equal(r.status, 400);
  });

  it('protected routes require a token (401)', async () => {
    for (const path of ['/clients', '/enquiries', '/projects', '/tasks', '/followups', '/documents', '/dashboard', '/reports/clients', '/users']) {
      const r = await h.api('GET', path);
      assert.equal(r.status, 401, `${path} should be protected`);
    }
  });

  it('rejects garbage, wrongly-signed, wrong-scheme and expired tokens', async () => {
    assert.equal((await h.api('GET', '/clients', { token: 'garbage.token.value' })).status, 401);

    const forged = jwt.sign({ sub: 'someone', role: 'ADMIN' }, 'a-different-secret-entirely');
    assert.equal((await h.api('GET', '/clients', { token: forged })).status, 401);

    const basic = await h.api('GET', '/clients', { headers: { Authorization: `Basic ${admin}` } });
    assert.equal(basic.status, 401);

    const me = await h.api('GET', '/auth/me', { token: admin });
    const expired = jwt.sign({ sub: me.body.user.id, role: 'ADMIN' }, process.env.TEST_JWT_SECRET, { expiresIn: -60 });
    const r = await h.api('GET', '/clients', { token: expired });
    assert.equal(r.status, 401);
    assert.match(r.body.message, /expired/i);
  });

  it('a valid token for a user that no longer exists is rejected', async () => {
    const token = jwt.sign({ sub: '00000000-0000-4000-8000-000000000000', role: 'ADMIN' }, process.env.TEST_JWT_SECRET, { expiresIn: 60 });
    assert.equal((await h.api('GET', '/clients', { token })).status, 401);
  });

  it('GET /auth/me returns the signed-in user', async () => {
    const r = await h.api('GET', '/auth/me', { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.role, 'ADMIN');
  });

  it('unknown routes return a JSON 404 for signed-in users', async () => {
    const r = await h.api('GET', '/definitely-not-a-route', { token: admin });
    assert.equal(r.status, 404);
    assert.equal(r.body.success, false);
  });

  it('malformed JSON bodies return 400, not 500', async () => {
    const res = await fetch(`${process.env.API_URL}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
    assert.equal(res.status, 400);
  });

  describe('role-based access', () => {
    let emp;
    before(async () => {
      emp = await h.createEmployee();
    });

    it('employee can read and create business records', async () => {
      assert.equal((await h.api('GET', '/clients', { token: emp.token })).status, 200);
      const c = await h.api('POST', '/clients', { token: emp.token, body: { companyName: h.uniq('EmpClient'), contactPerson: 'E', email: h.uniqEmail('c') } });
      assert.equal(c.status, 201);
    });

    it('employee is blocked from admin-only actions (403)', async () => {
      const t = emp.token;
      const enquiry = await h.createEnquiry(admin);
      const client = await h.createClient(admin);
      const project = await h.createProject(admin, client.id);
      const task = await h.createTask(admin, project.id);
      const milestone = await h.createMilestone(admin, project.id);
      const attempts = [
        h.api('POST', '/users', { token: t, body: { name: 'x', email: h.uniqEmail('x'), password: 'Passw0rdx' } }),
        h.api('PUT', `/users/${emp.id}`, { token: t, body: { role: 'ADMIN' } }),
        h.api('POST', '/services', { token: t, body: { name: h.uniq('svc') } }),
        h.api('DELETE', `/enquiries/${enquiry.id}`, { token: t }),
        h.api('DELETE', `/projects/${project.id}`, { token: t }),
        h.api('DELETE', `/tasks/${task.id}`, { token: t }),
        h.api('DELETE', `/milestones/${milestone.id}`, { token: t }),
      ];
      for (const r of await Promise.all(attempts)) {
        assert.equal(r.status, 403);
        assert.equal(r.body.message, 'You do not have permission to perform this action');
      }
    });

    it('employee cannot see disabled accounts in the user list; admin can', async () => {
      const other = await h.createEmployee();
      await h.api('PUT', `/users/${other.id}`, { token: admin, body: { isActive: false } });
      const asEmp = await h.api('GET', '/users?includeInactive=true', { token: emp.token });
      assert.ok(!asEmp.body.data.some((u) => u.id === other.id));
      const asAdmin = await h.api('GET', '/users?includeInactive=true', { token: admin });
      assert.ok(asAdmin.body.data.some((u) => u.id === other.id));
    });

    it('admin can create users; duplicate emails return 409; weak passwords return 400', async () => {
      const email = h.uniqEmail('dup');
      const ok = await h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email, password: 'Valid1234' } });
      assert.equal(ok.status, 201);
      assert.equal(ok.body.data.role, 'EMPLOYEE', 'role defaults to EMPLOYEE');
      assert.ok(!('passwordHash' in ok.body.data));
      const dup = await h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email, password: 'Valid1234' } });
      assert.equal(dup.status, 409);
      const weak = await h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email: h.uniqEmail('w'), password: 'short' } });
      assert.equal(weak.status, 400);
      const noDigit = await h.api('POST', '/users', { token: admin, body: { name: h.uniq('u'), email: h.uniqEmail('w'), password: 'onlyletters' } });
      assert.equal(noDigit.status, 400);
    });

    it('admin cannot disable or demote their own account', async () => {
      const me = await h.api('GET', '/auth/me', { token: admin });
      const r = await h.api('PUT', `/users/${me.body.user.id}`, { token: admin, body: { isActive: false } });
      assert.equal(r.status, 400);
      const r2 = await h.api('PUT', `/users/${me.body.user.id}`, { token: admin, body: { role: 'EMPLOYEE' } });
      assert.equal(r2.status, 400);
    });

    it('a disabled user is locked out immediately and cannot log in again', async () => {
      const victim = await h.createEmployee();
      assert.equal((await h.api('GET', '/clients', { token: victim.token })).status, 200);
      assert.equal((await h.api('PUT', `/users/${victim.id}`, { token: admin, body: { isActive: false } })).status, 200);
      assert.equal((await h.api('GET', '/clients', { token: victim.token })).status, 401);
      const login = await h.api('POST', '/auth/login', { body: { email: victim.email, password: victim.password } });
      assert.equal(login.status, 403);
    });

    it('password change: wrong current / weak new / same password are rejected; success works', async () => {
      const u = await h.createEmployee();
      const wrong = await h.api('PUT', '/auth/password', { token: u.token, body: { currentPassword: 'nope-nope-1', newPassword: 'Another123' } });
      assert.equal(wrong.status, 400);
      const weak = await h.api('PUT', '/auth/password', { token: u.token, body: { currentPassword: u.password, newPassword: 'abc' } });
      assert.equal(weak.status, 400);
      const same = await h.api('PUT', '/auth/password', { token: u.token, body: { currentPassword: u.password, newPassword: u.password } });
      assert.equal(same.status, 400);
      const ok = await h.api('PUT', '/auth/password', { token: u.token, body: { currentPassword: u.password, newPassword: 'Brandnew123' } });
      assert.equal(ok.status, 200);
      assert.equal((await h.api('POST', '/auth/login', { body: { email: u.email, password: u.password } })).status, 401);
      assert.equal((await h.api('POST', '/auth/login', { body: { email: u.email, password: 'Brandnew123' } })).status, 200);
    });

    it('profile name can be updated', async () => {
      const u = await h.createEmployee();
      const newName = h.uniq('renamed');
      const r = await h.api('PUT', '/auth/profile', { token: u.token, body: { name: newName } });
      assert.equal(r.status, 200);
      assert.equal(r.body.user.name, newName);
      assert.equal((await h.api('PUT', '/auth/profile', { token: u.token, body: { name: '  ' } })).status, 400);
    });
  });
});
