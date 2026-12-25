// Shared helpers for the API tests. Every record the tests create carries the "ZZTEST" prefix so that
// cleanup() can remove exactly those records and nothing else.
const crypto = require('crypto');

// Resolved lazily: cleanup-only callers (the runner's pre-run sweep) use the database but never the HTTP API.
function baseUrl() {
  if (!process.env.API_URL) throw new Error('API_URL is not set – run the tests with `npm run test:api`, which starts the test API for you.');
  return process.env.API_URL;
}

const PREFIX = 'ZZTEST';
const RUN = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
let counter = 0;
const uniq = (label = 'item') => `${PREFIX} ${label} ${RUN}-${++counter}`;
const uniqEmail = (label = 'user') => `zztest.${label}.${RUN}.${++counter}@example.test`;

/** Minimal fetch wrapper: returns { status, body, headers } (or the raw Response with raw:true). */
async function api(method, url, { token, body, form, raw, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(baseUrl() + url, { method, headers: h, body: payload });
  if (raw) return res;
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, body: json, headers: res.headers };
}

const iso = (days) => new Date(Date.now() + days * 86400000).toISOString();
const dateOnly = (days) => iso(days).slice(0, 10);

let adminTokenPromise;
/** Admin JWT (credentials come from the test environment, never from source code). */
function adminToken() {
  adminTokenPromise ||= api('POST', '/auth/login', { body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } }).then((r) => {
    if (r.status !== 200) throw new Error(`Admin login failed (${r.status}) – check TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD`);
    return r.body.token;
  });
  return adminTokenPromise;
}

async function createEmployee(overrides = {}) {
  const admin = await adminToken();
  const user = { name: uniq('employee'), email: uniqEmail('emp'), password: `Emp${crypto.randomBytes(5).toString('hex')}9`, role: 'EMPLOYEE', ...overrides };
  const res = await api('POST', '/users', { token: admin, body: user });
  if (res.status !== 201) throw new Error(`createEmployee failed: ${res.status} ${JSON.stringify(res.body)}`);
  const login = await api('POST', '/auth/login', { body: { email: user.email, password: user.password } });
  return { ...user, id: res.body.data.id, token: login.body.token };
}

async function must(promise, expected = 201) {
  const res = await promise;
  if (res.status !== expected) throw new Error(`Setup call failed: expected ${expected}, got ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
}

const createClient = (token, o = {}) =>
  must(api('POST', '/clients', { token, body: { companyName: uniq('Client'), contactPerson: 'Test Contact', email: uniqEmail('client'), phone: '+91 98765 43210', ...o } }));

const createEnquiry = (token, o = {}) =>
  must(api('POST', '/enquiries', { token, body: { title: uniq('Enquiry'), companyName: uniq('Prospect'), contactPerson: 'Test Prospect', email: uniqEmail('prospect'), source: 'WEBSITE', ...o } }));

const createProject = (token, clientId, o = {}) => must(api('POST', '/projects', { token, body: { title: uniq('Project'), clientId, ...o } }));

const createMilestone = (token, projectId, o = {}) => must(api('POST', `/projects/${projectId}/milestones`, { token, body: { title: uniq('Milestone'), ...o } }));

const createTask = (token, projectId, o = {}) => must(api('POST', '/tasks', { token, body: { projectId, title: uniq('Task'), ...o } }));

const createFollowUp = (token, o = {}) => must(api('POST', '/followups', { token, body: { followUpDate: iso(1), notes: uniq('notes'), method: 'PHONE', ...o } }));

function textFile(name, content, type = 'text/plain') {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), name);
  return form;
}

/** Removes ONLY records created by the tests (prefix match). Safe to call repeatedly. */
/**
 * Removes records created by tests. By default only records created by THIS process (names/emails contain its unique RUN id)
 * are removed, so parallel test files cannot delete each other's data. `cleanup({ all: true })` sweeps every ZZTEST record
 * (used once before a run, to remove leftovers of crashed runs). Real data (no ZZTEST prefix) is never touched.
 */
async function cleanup({ all = false } = {}) {
  const prisma = require('../../src/utils/prisma');
  const text = all ? { startsWith: PREFIX } : { startsWith: PREFIX, contains: RUN };
  const prefixedClients = { companyName: text };
  await prisma.document.deleteMany({ where: { project: { OR: [{ title: text }, { client: prefixedClients }] } } });
  await prisma.project.deleteMany({ where: { OR: [{ title: text }, { client: prefixedClients }] } }); // milestones + tasks cascade
  await prisma.followUp.deleteMany({ where: { OR: [{ client: prefixedClients }, { enquiry: { OR: [{ title: text }, { companyName: text }] } }] } });
  await prisma.enquiry.deleteMany({ where: { OR: [{ title: text }, { companyName: text }, { client: prefixedClients }] } });
  await prisma.client.deleteMany({ where: prefixedClients });
  await prisma.user.deleteMany({ where: { email: all ? { startsWith: 'zztest.' } : { startsWith: 'zztest.', contains: RUN } } });
}

async function disconnect() {
  await require('../../src/utils/prisma').$disconnect();
}

module.exports = {
  PREFIX,
  RUN,
  api,
  iso,
  dateOnly,
  uniq,
  uniqEmail,
  adminToken,
  createEmployee,
  createClient,
  createEnquiry,
  createProject,
  createMilestone,
  createTask,
  createFollowUp,
  textFile,
  cleanup,
  disconnect,
};
