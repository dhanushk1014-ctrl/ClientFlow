// Shared Prisma "where" builders used by list endpoints AND by reports, so filters behave identically everywhere.
const { dateRange } = require('../utils/helpers');

const contains = (v) => ({ contains: v, mode: 'insensitive' });
const csvList = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : undefined);
const inList = (v) => {
  const list = csvList(v);
  return list && list.length ? { in: list } : undefined;
};

function clientWhere(q = {}) {
  const where = {};
  if (q.status) where.status = q.status;
  if (q.q) {
    const s = String(q.q).trim();
    where.OR = [
      { companyName: contains(s) },
      { contactPerson: contains(s) },
      { email: contains(s) },
      { phone: contains(s) },
      { location: contains(s) },
    ];
  }
  const created = dateRange(q.from, q.to);
  if (created) where.createdAt = created;
  return where;
}

function enquiryWhere(q = {}) {
  const where = {};
  const status = inList(q.status);
  if (status) where.status = status;
  const source = inList(q.source);
  if (source) where.source = source;
  if (q.serviceCategoryId) where.serviceCategoryId = q.serviceCategoryId;
  const range = dateRange(q.from, q.to);
  if (range) where.enquiryDate = range;
  if (q.q) {
    const s = String(q.q).trim();
    where.OR = [{ title: contains(s) }, { companyName: contains(s) }, { contactPerson: contains(s) }, { email: contains(s) }];
  }
  return where;
}

function followUpWhere(q = {}, now = new Date()) {
  const where = {};
  if (q.status) where.status = q.status;
  if (q.clientId) where.clientId = q.clientId;
  if (q.enquiryId) where.enquiryId = q.enquiryId;
  const range = dateRange(q.from, q.to);
  if (range) where.followUpDate = range;
  if (q.view === 'overdue') {
    where.status = 'PENDING';
    where.followUpDate = { ...(where.followUpDate || {}), lt: now };
  } else if (q.view === 'upcoming') {
    where.status = 'PENDING';
    where.followUpDate = { ...(where.followUpDate || {}), gte: now };
  }
  if (q.q) {
    const s = String(q.q).trim();
    where.OR = [
      { notes: contains(s) },
      { nextAction: contains(s) },
      { client: { companyName: contains(s) } },
      { enquiry: { title: contains(s) } },
    ];
  }
  return where;
}

function projectWhere(q = {}, now = new Date()) {
  const where = {};
  if (q.clientId) where.clientId = q.clientId;
  if (q.serviceCategoryId) where.serviceCategoryId = q.serviceCategoryId;
  const priority = inList(q.priority);
  if (priority) where.priority = priority;
  const status = inList(q.status);
  if (status) where.status = status;
  const range = dateRange(q.from, q.to); // filters by deadline
  if (range) where.deadline = range;
  if (q.overdue === 'true' || q.overdue === true) {
    where.deadline = { ...(where.deadline || {}), lt: now };
    where.status = { not: 'COMPLETED' };
  }
  if (q.q) {
    const s = String(q.q).trim();
    where.OR = [{ title: contains(s) }, { client: { companyName: contains(s) } }];
  }
  return where;
}

function taskWhere(q = {}, now = new Date(), userId) {
  const where = {};
  if (q.projectId) where.projectId = q.projectId;
  if (q.milestoneId) where.milestoneId = q.milestoneId;
  if (q.assignedToId) where.assignedToId = q.assignedToId;
  if (q.mine === 'true' && userId) where.assignedToId = userId;
  const status = inList(q.status);
  if (status) where.status = status;
  const priority = inList(q.priority);
  if (priority) where.priority = priority;
  const range = dateRange(q.from, q.to); // filters by due date
  if (range) where.dueDate = range;
  if (q.overdue === 'true' || q.overdue === true) {
    where.dueDate = { ...(where.dueDate || {}), lt: now };
    where.status = { not: 'COMPLETED' };
  }
  if (q.q) {
    const s = String(q.q).trim();
    where.OR = [{ title: contains(s) }, { description: contains(s) }, { project: { title: contains(s) } }];
  }
  return where;
}

module.exports = { clientWhere, enquiryWhere, followUpWhere, projectWhere, taskWhere };
