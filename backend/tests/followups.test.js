const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Follow-ups', () => {
  let admin;
  let client;
  let enquiry;
  before(async () => {
    admin = await h.adminToken();
    client = await h.createClient(admin);
    enquiry = await h.createEnquiry(admin);
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  it('creates a follow-up for a client (status PENDING, createdBy set)', async () => {
    const r = await h.api('POST', '/followups', { token: admin, body: { clientId: client.id, followUpDate: h.iso(2), notes: 'Discuss scope', method: 'VIDEO_CALL', nextAction: 'Send quote' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.status, 'PENDING');
    assert.equal(r.body.data.method, 'VIDEO_CALL');
    assert.equal(r.body.data.nextAction, 'Send quote');
    assert.equal(r.body.data.client.id, client.id);
    assert.ok(r.body.data.createdBy.id);
  });

  it('creates a follow-up for an enquiry', async () => {
    const r = await h.api('POST', '/followups', { token: admin, body: { enquiryId: enquiry.id, followUpDate: h.iso(1), notes: 'Intro call' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.enquiry.id, enquiry.id);
    assert.equal(r.body.data.method, 'PHONE', 'method defaults to PHONE');
  });

  it('validates input and parent records', async () => {
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { followUpDate: h.iso(1), notes: 'orphan' } })).status, 400, 'needs a client or enquiry');
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { clientId: client.id, notes: 'no date' } })).status, 400);
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { clientId: client.id, followUpDate: h.iso(1), notes: '   ' } })).status, 400);
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { clientId: client.id, followUpDate: 'tomorrow', notes: 'x' } })).status, 400);
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { clientId: client.id, followUpDate: h.iso(1), notes: 'x', method: 'TELEPATHY' } })).status, 400);
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { enquiryId: '00000000-0000-4000-8000-000000000000', followUpDate: h.iso(1), notes: 'x' } })).status, 404);
    assert.equal((await h.api('POST', '/followups', { token: admin, body: { clientId: '00000000-0000-4000-8000-000000000000', followUpDate: h.iso(1), notes: 'x' } })).status, 404);
  });

  it('retrieves records: list, by id, by client, by enquiry, text search', async () => {
    const c = await h.createClient(admin);
    const f = await h.createFollowUp(admin, { clientId: c.id, notes: `findme ${h.RUN}` });
    const one = await h.api('GET', `/followups/${f.id}`, { token: admin });
    assert.equal(one.status, 200);
    assert.equal(one.body.data.id, f.id);
    const byClient = await h.api('GET', `/followups?clientId=${c.id}`, { token: admin });
    assert.deepEqual(byClient.body.data.map((x) => x.id), [f.id]);
    const search = await h.api('GET', `/followups?q=${encodeURIComponent(`findme ${h.RUN}`)}`, { token: admin });
    assert.ok(search.body.data.some((x) => x.id === f.id));
    assert.equal((await h.api('GET', '/followups/00000000-0000-4000-8000-000000000000', { token: admin })).status, 404);
    assert.ok((await h.api('GET', '/followups?page=1&limit=5', { token: admin })).body.meta.limit === 5);
  });

  it('separates overdue and upcoming pending follow-ups', async () => {
    const c = await h.createClient(admin);
    const past = await h.createFollowUp(admin, { clientId: c.id, followUpDate: h.iso(-3) });
    const future = await h.createFollowUp(admin, { clientId: c.id, followUpDate: h.iso(3) });
    const done = await h.createFollowUp(admin, { clientId: c.id, followUpDate: h.iso(-5), status: 'COMPLETED' });

    const overdue = (await h.api('GET', `/followups?view=overdue&clientId=${c.id}`, { token: admin })).body.data.map((x) => x.id);
    assert.deepEqual(overdue, [past.id], 'only pending + past-dated');
    const upcoming = (await h.api('GET', `/followups?view=upcoming&clientId=${c.id}`, { token: admin })).body.data.map((x) => x.id);
    assert.deepEqual(upcoming, [future.id]);
    const completed = (await h.api('GET', `/followups?status=COMPLETED&clientId=${c.id}`, { token: admin })).body.data.map((x) => x.id);
    assert.deepEqual(completed, [done.id]);
    assert.ok((await h.api('GET', `/followups?clientId=${c.id}`, { token: admin })).body.meta.total === 3);
  });

  it('updates a follow-up and records completedAt when the status changes', async () => {
    const f = await h.createFollowUp(admin, { clientId: client.id });
    const edited = await h.api('PUT', `/followups/${f.id}`, { token: admin, body: { notes: 'Edited notes', nextAction: 'Call back', followUpDate: h.iso(5) } });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.notes, 'Edited notes');
    assert.equal(edited.body.data.status, 'PENDING', 'partial update keeps the status');

    const done = await h.api('PUT', `/followups/${f.id}`, { token: admin, body: { status: 'COMPLETED' } });
    assert.ok(done.body.data.completedAt);
    const reopened = await h.api('PUT', `/followups/${f.id}`, { token: admin, body: { status: 'PENDING' } });
    assert.equal(reopened.body.data.completedAt, null);
    const cancelled = await h.api('PUT', `/followups/${f.id}`, { token: admin, body: { status: 'CANCELLED' } });
    assert.equal(cancelled.body.data.status, 'CANCELLED');
  });

  it('completes a follow-up, appends the outcome and schedules the next one atomically', async () => {
    const f = await h.createFollowUp(admin, { clientId: client.id, notes: 'Original notes' });
    const r = await h.api('POST', `/followups/${f.id}/complete`, {
      token: admin,
      body: { notes: 'Client interested', next: { followUpDate: h.iso(7), notes: 'Review proposal', method: 'MEETING', nextAction: 'Sign contract' } },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.completed.status, 'COMPLETED');
    assert.ok(r.body.data.completed.completedAt);
    assert.match(r.body.data.completed.notes, /Original notes[\s\S]*Outcome: Client interested/);
    assert.equal(r.body.data.next.status, 'PENDING');
    assert.equal(r.body.data.next.clientId, client.id, 'next follow-up stays on the same client');
    assert.equal(r.body.data.next.method, 'MEETING');

    const again = await h.api('POST', `/followups/${f.id}/complete`, { token: admin, body: {} });
    assert.equal(again.status, 409);
  });

  it('completing without scheduling a next follow-up works', async () => {
    const f = await h.createFollowUp(admin, { clientId: client.id });
    const r = await h.api('POST', `/followups/${f.id}/complete`, { token: admin, body: {} });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.next, null);
  });

  it('rejects an invalid "next" follow-up without completing the current one', async () => {
    const f = await h.createFollowUp(admin, { clientId: client.id });
    const r = await h.api('POST', `/followups/${f.id}/complete`, { token: admin, body: { next: { notes: 'missing date' } } });
    assert.equal(r.status, 400);
    assert.equal((await h.api('GET', `/followups/${f.id}`, { token: admin })).body.data.status, 'PENDING');
  });

  it('deletes a follow-up', async () => {
    const f = await h.createFollowUp(admin, { clientId: client.id });
    assert.equal((await h.api('DELETE', `/followups/${f.id}`, { token: admin })).status, 200);
    assert.equal((await h.api('GET', `/followups/${f.id}`, { token: admin })).status, 404);
  });

  it('employees can manage follow-ups', async () => {
    const emp = await h.createEmployee();
    const f = await h.createFollowUp(emp.token, { clientId: client.id });
    assert.equal((await h.api('PUT', `/followups/${f.id}`, { token: emp.token, body: { notes: 'emp edit' } })).status, 200);
    assert.equal((await h.api('POST', `/followups/${f.id}/complete`, { token: emp.token, body: {} })).status, 200);
  });
});
