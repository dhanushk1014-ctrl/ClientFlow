const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./support/helpers');

describe('Enquiries', () => {
  let admin;
  let service;
  before(async () => {
    admin = await h.adminToken();
    service = (await h.api('GET', '/services', { token: admin })).body.data[0];
  });
  after(async () => {
    await h.cleanup();
    await h.disconnect();
  });

  const body = (o = {}) => ({ title: h.uniq('Website revamp'), companyName: h.uniq('Prospect'), contactPerson: 'Hank', email: h.uniqEmail('hank'), source: 'REFERRAL', description: 'Needs a new site', ...o });

  it('creates an enquiry with default status NEW and the requested service', async () => {
    const r = await h.api('POST', '/enquiries', { token: admin, body: body({ serviceCategoryId: service.id }) });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.status, 'NEW');
    assert.equal(r.body.data.serviceCategory.id, service.id);
    assert.equal(r.body.data.clientId, null);
    assert.ok(r.body.data.enquiryDate);
  });

  it('validates required fields, enums and ids', async () => {
    const empty = await h.api('POST', '/enquiries', { token: admin, body: {} });
    assert.equal(empty.status, 400);
    const fields = empty.body.details.map((d) => d.field);
    for (const f of ['title', 'companyName', 'contactPerson', 'email']) assert.ok(fields.includes(f));
    assert.equal((await h.api('POST', '/enquiries', { token: admin, body: body({ source: 'CARRIER_PIGEON' }) })).status, 400);
    assert.equal((await h.api('POST', '/enquiries', { token: admin, body: body({ status: 'MAYBE' }) })).status, 400);
    assert.equal((await h.api('POST', '/enquiries', { token: admin, body: body({ email: 'nope' }) })).status, 400);
    assert.equal((await h.api('POST', '/enquiries', { token: admin, body: body({ serviceCategoryId: 'not-a-uuid' }) })).status, 400);
    assert.equal((await h.api('POST', '/enquiries', { token: admin, body: body({ enquiryDate: 'yesterday-ish' }) })).status, 400);
  });

  it('retrieves a single enquiry with its follow-ups, and 404s for unknown ids', async () => {
    const e = await h.createEnquiry(admin);
    const r = await h.api('GET', `/enquiries/${e.id}`, { token: admin });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body.data.followUps));
    assert.equal((await h.api('GET', '/enquiries/00000000-0000-4000-8000-000000000000', { token: admin })).status, 404);
  });

  it('updates enquiry details and status', async () => {
    const e = await h.createEnquiry(admin);
    for (const status of ['CONTACTED', 'FOLLOW_UP_REQUIRED', 'REJECTED', 'CONFIRMED']) {
      const r = await h.api('PUT', `/enquiries/${e.id}`, { token: admin, body: { status } });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.status, status);
    }
    const edited = await h.api('PUT', `/enquiries/${e.id}`, { token: admin, body: { title: 'Renamed', description: 'Changed' } });
    assert.equal(edited.body.data.title, 'Renamed');
    assert.equal(edited.body.data.status, 'CONFIRMED', 'a partial update must not reset the status');
  });

  it('filters by status, source, service, date range and search text', async () => {
    const tag = h.uniq('Filter');
    const a = await h.createEnquiry(admin, { title: `${tag} A`, source: 'WEBSITE', status: 'NEW', serviceCategoryId: service.id });
    const b = await h.createEnquiry(admin, { title: `${tag} B`, source: 'EMAIL', status: 'REJECTED' });
    const ids = async (qs) => (await h.api('GET', `/enquiries?q=${encodeURIComponent(tag)}&${qs}`, { token: admin })).body.data.map((x) => x.id);

    assert.deepEqual((await ids('status=NEW')).sort(), [a.id]);
    assert.deepEqual(await ids('status=REJECTED'), [b.id]);
    assert.deepEqual((await ids('status=NEW,REJECTED')).sort(), [a.id, b.id].sort());
    assert.deepEqual(await ids('source=EMAIL'), [b.id]);
    assert.deepEqual(await ids(`serviceCategoryId=${service.id}`), [a.id]);
    assert.equal((await ids(`from=${h.dateOnly(0)}&to=${h.dateOnly(0)}`)).length, 2, 'today is inside the range');
    assert.equal((await ids('from=2000-01-01&to=2000-12-31')).length, 0);
    assert.equal((await ids('from=garbage')).length, 2, 'invalid dates are ignored, not fatal');
    assert.equal((await h.api('GET', '/enquiries?status=BOGUS', { token: admin })).status, 400);
  });

  it('tracks enquiry sources', async () => {
    for (const source of ['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'EMAIL']) {
      const e = await h.api('POST', '/enquiries', { token: admin, body: body({ source }) });
      assert.equal(e.status, 201);
      assert.equal(e.body.data.source, source);
    }
  });

  describe('conversion to client', () => {
    it('refuses to convert an enquiry that is not CONFIRMED (400)', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONTACTED' });
      const r = await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} });
      assert.equal(r.status, 400);
    });

    it('converts a confirmed enquiry into a client and links them', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONFIRMED', serviceCategoryId: service.id, phone: '+91 44444 11111', description: 'Build portal' });
      const r = await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} });
      assert.equal(r.status, 201);
      const { client, enquiry } = r.body.data;
      assert.equal(client.companyName, e.companyName);
      assert.equal(client.contactPerson, e.contactPerson);
      assert.equal(client.email, e.email);
      assert.equal(client.phone, '+91 44444 11111');
      assert.equal(client.status, 'ACTIVE');
      assert.match(client.serviceRequirements, /Build portal/);
      assert.equal(enquiry.clientId, client.id);
      assert.ok(enquiry.convertedAt);

      const profile = await h.api('GET', `/clients/${client.id}`, { token: admin });
      assert.ok(profile.body.data.enquiries.some((x) => x.id === e.id), 'enquiry appears on the client profile');
    });

    it('prevents converting the same enquiry twice (409 ALREADY_CONVERTED)', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      assert.equal((await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} })).status, 201);
      const again = await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} });
      assert.equal(again.status, 409);
      assert.equal(again.body.code, 'ALREADY_CONVERTED');
    });

    it('blocks duplicate clients: exact match must be linked, similar match can be forced', async () => {
      const first = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      const { client } = (await h.api('POST', `/enquiries/${first.id}/convert`, { token: admin, body: {} })).body.data;

      // exact duplicate (same company + email)
      const exact = await h.createEnquiry(admin, { status: 'CONFIRMED', companyName: first.companyName, email: first.email });
      const blocked = await h.api('POST', `/enquiries/${exact.id}/convert`, { token: admin, body: {} });
      assert.equal(blocked.status, 409);
      assert.equal(blocked.body.code, 'DUPLICATE_CLIENT');
      assert.equal(blocked.body.canForceCreate, false);
      assert.equal(blocked.body.matches.length, 1);
      assert.equal(blocked.body.matches[0].id, client.id);
      const stillBlocked = await h.api('POST', `/enquiries/${exact.id}/convert`, { token: admin, body: { forceCreate: true } });
      assert.equal(stillBlocked.status, 409, 'forceCreate cannot bypass an exact duplicate');

      // link to the existing client instead
      const linked = await h.api('POST', `/enquiries/${exact.id}/convert`, { token: admin, body: { linkToClientId: client.id } });
      assert.equal(linked.status, 201);
      assert.equal(linked.body.data.enquiry.clientId, client.id);

      // similar (same company name, different email): warned, but may be forced
      const similar = await h.createEnquiry(admin, { status: 'CONFIRMED', companyName: first.companyName, email: h.uniqEmail('different') });
      const warn = await h.api('POST', `/enquiries/${similar.id}/convert`, { token: admin, body: {} });
      assert.equal(warn.status, 409);
      assert.equal(warn.body.canForceCreate, true);
      const forced = await h.api('POST', `/enquiries/${similar.id}/convert`, { token: admin, body: { forceCreate: true } });
      assert.equal(forced.status, 201);
      assert.notEqual(forced.body.data.client.id, client.id);
    });

    it('rejects linking to a client that does not exist (404)', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      const r = await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: { linkToClientId: '00000000-0000-4000-8000-000000000000' } });
      assert.equal(r.status, 404);
    });

    it('moves existing follow-ups to the new client', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      const fu = await h.createFollowUp(admin, { enquiryId: e.id });
      const { client } = (await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} })).body.data;
      const profile = await h.api('GET', `/clients/${client.id}`, { token: admin });
      assert.ok(profile.body.data.followUps.some((f) => f.id === fu.id));
    });

    it('a converted enquiry keeps CONFIRMED status and cannot be deleted', async () => {
      const e = await h.createEnquiry(admin, { status: 'CONFIRMED' });
      await h.api('POST', `/enquiries/${e.id}/convert`, { token: admin, body: {} });
      const back = await h.api('PUT', `/enquiries/${e.id}`, { token: admin, body: { status: 'NEW' } });
      assert.equal(back.status, 409);
      const del = await h.api('DELETE', `/enquiries/${e.id}`, { token: admin });
      assert.equal(del.status, 409);
    });
  });

  it('admin can delete an unconverted enquiry; its follow-ups go with it', async () => {
    const e = await h.createEnquiry(admin);
    const fu = await h.createFollowUp(admin, { enquiryId: e.id });
    assert.equal((await h.api('DELETE', `/enquiries/${e.id}`, { token: admin })).status, 200);
    assert.equal((await h.api('GET', `/enquiries/${e.id}`, { token: admin })).status, 404);
    assert.equal((await h.api('GET', `/followups/${fu.id}`, { token: admin })).status, 404);
    assert.equal((await h.api('DELETE', `/enquiries/${e.id}`, { token: admin })).status, 404);
  });
});
