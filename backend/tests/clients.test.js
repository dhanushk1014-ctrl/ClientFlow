const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Clients', () => {
  let admin;
  before(async () => {
    admin = await h.adminToken();
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  const body = (o = {}) => ({ companyName: h.uniq('Acme'), contactPerson: 'Jane Doe', email: h.uniqEmail('jane'), phone: '+91 98765 43210', website: 'acme.example.com', location: 'Chennai', address: '1 Main St', serviceRequirements: 'Website', notes: 'VIP', ...o });

  it('creates a client (201) with defaults and trims text', async () => {
    const payload = body({ companyName: `  ${h.uniq('Trim')}  `, email: `  ${h.uniqEmail('Mixed')}  `.toUpperCase().replace(/\s/g, '') });
    const r = await h.api('POST', '/clients', { token: admin, body: payload });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.status, 'ACTIVE');
    assert.equal(r.body.data.companyName, payload.companyName.trim());
    assert.equal(r.body.data.email, payload.email.toLowerCase(), 'emails are normalised to lower case');
    assert.ok(r.body.data.id && r.body.data.createdAt);
  });

  it('stores empty optional fields as null', async () => {
    const r = await h.api('POST', '/clients', { token: admin, body: body({ phone: '', website: '', address: '', notes: '' }) });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.phone, null);
    assert.equal(r.body.data.website, null);
    assert.equal(r.body.data.notes, null);
  });

  it('validates required fields and formats', async () => {
    const missing = await h.api('POST', '/clients', { token: admin, body: {} });
    assert.equal(missing.status, 400);
    const fields = missing.body.details.map((d) => d.field);
    for (const f of ['companyName', 'contactPerson', 'email']) assert.ok(fields.includes(f), `${f} should be reported`);

    assert.equal((await h.api('POST', '/clients', { token: admin, body: body({ email: 'bad-email' }) })).status, 400);
    assert.equal((await h.api('POST', '/clients', { token: admin, body: body({ phone: 'call me maybe' }) })).status, 400);
    assert.equal((await h.api('POST', '/clients', { token: admin, body: body({ website: 'not a url' }) })).status, 400);
    assert.equal((await h.api('POST', '/clients', { token: admin, body: body({ companyName: 'x'.repeat(250) }) })).status, 400);
    assert.equal((await h.api('POST', '/clients', { token: admin, body: body({ companyName: '   ' }) })).status, 400);
  });

  it('rejects duplicate company + email (case-insensitive) with 409 DUPLICATE_CLIENT', async () => {
    const original = body();
    assert.equal((await h.api('POST', '/clients', { token: admin, body: original })).status, 201);
    const dup = await h.api('POST', '/clients', { token: admin, body: { ...original, companyName: original.companyName.toUpperCase(), email: original.email.toUpperCase() } });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.code, 'DUPLICATE_CLIENT');
    // same company, different contact email is allowed
    assert.equal((await h.api('POST', '/clients', { token: admin, body: { ...original, email: h.uniqEmail('other') } })).status, 201);
  });

  it('lists clients with pagination metadata and caps the page size', async () => {
    for (let i = 0; i < 3; i++) await h.createClient(admin);
    const r = await h.api('GET', '/clients?page=1&limit=2', { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.length, 2);
    assert.equal(r.body.meta.limit, 2);
    assert.ok(r.body.meta.total >= 3);
    assert.equal(r.body.meta.totalPages, Math.ceil(r.body.meta.total / 2));
    const huge = await h.api('GET', '/clients?limit=100000', { token: admin });
    assert.equal(huge.body.meta.limit, 100, 'limit is capped at 100');
    const junk = await h.api('GET', '/clients?page=abc&limit=xyz', { token: admin });
    assert.equal(junk.status, 200);
    assert.equal(junk.body.meta.page, 1);
  });

  it('gets a client by id including related collections', async () => {
    const c = await h.createClient(admin);
    const r = await h.api('GET', `/clients/${c.id}`, { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.id, c.id);
    for (const k of ['projects', 'enquiries', 'followUps']) assert.ok(Array.isArray(r.body.data[k]), `${k} array`);
  });

  it('returns 404 for an unknown client', async () => {
    assert.equal((await h.api('GET', '/clients/00000000-0000-4000-8000-000000000000', { token: admin })).status, 404);
    assert.equal((await h.api('GET', '/clients/not-a-real-id', { token: admin })).status, 404);
    assert.equal((await h.api('PUT', '/clients/00000000-0000-4000-8000-000000000000', { token: admin, body: { notes: 'x' } })).status, 404);
  });

  it('searches by company name, contact person, email and phone (case-insensitive)', async () => {
    const c = await h.createClient(admin, { contactPerson: `Zed${h.RUN}Person`, phone: '+91 55555 12345' });
    const find = async (q) => (await h.api('GET', `/clients?q=${encodeURIComponent(q)}`, { token: admin })).body.data.map((x) => x.id);
    assert.ok((await find(c.companyName.toLowerCase())).includes(c.id), 'by company');
    assert.ok((await find(`ZED${h.RUN}person`.toLowerCase())).includes(c.id), 'by contact');
    assert.ok((await find(c.email.toUpperCase())).includes(c.id), 'by email');
    assert.ok((await find('55555 12345')).includes(c.id), 'by phone');
    assert.equal((await find(`nothing-matches-${h.RUN}-zzz`)).length, 0);
  });

  it('updates a client partially without touching other fields', async () => {
    const c = await h.createClient(admin, { notes: 'before' });
    const r = await h.api('PUT', `/clients/${c.id}`, { token: admin, body: { notes: 'after', location: 'Mumbai' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.notes, 'after');
    assert.equal(r.body.data.location, 'Mumbai');
    assert.equal(r.body.data.companyName, c.companyName);
    assert.equal(r.body.data.email, c.email);
    assert.equal((await h.api('PUT', `/clients/${c.id}`, { token: admin, body: { email: 'broken' } })).status, 400);
  });

  it('prevents updating a client into a duplicate of another', async () => {
    const a = await h.createClient(admin);
    const b = await h.createClient(admin);
    const r = await h.api('PUT', `/clients/${b.id}`, { token: admin, body: { companyName: a.companyName, email: a.email } });
    assert.equal(r.status, 409);
  });

  it('archives and restores a client; filters by status', async () => {
    const c = await h.createClient(admin);
    const archived = await h.api('PATCH', `/clients/${c.id}/archive`, { token: admin });
    assert.equal(archived.status, 200);
    assert.equal(archived.body.data.status, 'ARCHIVED');

    const inArchived = await h.api('GET', `/clients?status=ARCHIVED&q=${encodeURIComponent(c.companyName)}`, { token: admin });
    assert.ok(inArchived.body.data.some((x) => x.id === c.id));
    const inActive = await h.api('GET', `/clients?status=ACTIVE&q=${encodeURIComponent(c.companyName)}`, { token: admin });
    assert.ok(!inActive.body.data.some((x) => x.id === c.id));
    const options = await h.api('GET', '/clients/options', { token: admin });
    assert.ok(!options.body.data.some((x) => x.id === c.id), 'archived clients are hidden from dropdown options');
    const optionsAll = await h.api('GET', '/clients/options?includeArchived=true', { token: admin });
    assert.ok(optionsAll.body.data.some((x) => x.id === c.id));

    const restored = await h.api('PATCH', `/clients/${c.id}/restore`, { token: admin });
    assert.equal(restored.body.data.status, 'ACTIVE');
    assert.equal((await h.api('PATCH', '/clients/00000000-0000-4000-8000-000000000000/archive', { token: admin })).status, 404);
  });

  it('rejects an invalid status filter with 400 instead of crashing', async () => {
    const r = await h.api('GET', '/clients?status=BOGUS', { token: admin });
    assert.equal(r.status, 400);
  });

  it('clients cannot be hard-deleted through the API (archive only)', async () => {
    const c = await h.createClient(admin);
    const r = await h.api('DELETE', `/clients/${c.id}`, { token: admin });
    assert.equal(r.status, 404);
    assert.equal((await h.api('GET', `/clients/${c.id}`, { token: admin })).status, 200);
  });

  it('filters by created date range', async () => {
    const c = await h.createClient(admin);
    const today = h.dateOnly(0);
    const inRange = await h.api('GET', `/clients?from=${today}&to=${today}&q=${encodeURIComponent(c.companyName)}`, { token: admin });
    assert.ok(inRange.body.data.some((x) => x.id === c.id));
    const out = await h.api('GET', `/clients?from=2000-01-01&to=2000-01-31&q=${encodeURIComponent(c.companyName)}`, { token: admin });
    assert.equal(out.body.data.length, 0);
  });
});
