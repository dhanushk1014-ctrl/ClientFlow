const prisma = require('../utils/prisma');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { followUpWhere } = require('../services/filters');

const SORTABLE = ['followUpDate', 'createdAt', 'status'];
const include = {
  client: { select: { id: true, companyName: true } },
  enquiry: { select: { id: true, title: true, companyName: true } },
  createdBy: { select: { id: true, name: true } },
};

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const where = followUpWhere(req.query);
  // Upcoming/overdue views read best soonest-first
  const defaultOrder = req.query.view ? { followUpDate: 'asc' } : null;
  const [total, rows] = await Promise.all([
    prisma.followUp.count({ where }),
    prisma.followUp.findMany({
      where,
      orderBy: req.query.sortBy ? parseSort(req.query, SORTABLE, 'followUpDate') : defaultOrder || { followUpDate: 'desc' },
      skip: pg.skip,
      take: pg.take,
      include,
    }),
  ]);
  res.json({ success: true, ...paginated(rows, total, pg) });
});

const getOne = asyncHandler(async (req, res) => {
  const row = await prisma.followUp.findUnique({ where: { id: req.params.id }, include });
  if (!row) throw new ApiError(404, 'Follow-up not found');
  res.json({ success: true, data: row });
});

/** Resolve and validate the client / enquiry a follow-up belongs to. */
async function resolveParents(clientId, enquiryId) {
  if (!clientId && !enquiryId) throw new ApiError(400, 'Select a client or an enquiry for this follow-up');
  let resolvedClientId = clientId || null;
  if (enquiryId) {
    const enquiry = await prisma.enquiry.findUnique({ where: { id: enquiryId } });
    if (!enquiry) throw new ApiError(404, 'Enquiry not found');
    // If the enquiry was converted, keep the follow-up attached to that client as well
    if (!resolvedClientId && enquiry.clientId) resolvedClientId = enquiry.clientId;
  }
  if (resolvedClientId) {
    const client = await prisma.client.findUnique({ where: { id: resolvedClientId } });
    if (!client) throw new ApiError(404, 'Client not found');
  }
  return { clientId: resolvedClientId, enquiryId: enquiryId || null };
}

const create = asyncHandler(async (req, res) => {
  const parents = await resolveParents(req.body.clientId, req.body.enquiryId);
  const data = { ...req.body, ...parents, createdById: req.user.id };
  if (data.status === 'COMPLETED') data.completedAt = new Date();
  const row = await prisma.followUp.create({ data, include });
  res.status(201).json({ success: true, data: row });
});

const update = asyncHandler(async (req, res) => {
  const existing = await prisma.followUp.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Follow-up not found');
  const data = { ...req.body };
  if ('clientId' in data || 'enquiryId' in data) {
    Object.assign(data, await resolveParents(data.clientId ?? existing.clientId, data.enquiryId ?? existing.enquiryId));
  }
  if (data.status) data.completedAt = data.status === 'COMPLETED' ? existing.completedAt || new Date() : null;
  const row = await prisma.followUp.update({ where: { id: existing.id }, data, include });
  res.json({ success: true, data: row });
});

/** Mark a follow-up done, optionally scheduling the next one in the same step. */
const complete = asyncHandler(async (req, res) => {
  const existing = await prisma.followUp.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Follow-up not found');
  if (existing.status === 'COMPLETED') throw new ApiError(409, 'This follow-up is already completed');
  const { notes, next } = req.body;

  const result = await prisma.$transaction(async (tx) => {
    const done = await tx.followUp.update({
      where: { id: existing.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        ...(notes ? { notes: `${existing.notes}\n\nOutcome: ${notes}` } : {}),
      },
      include,
    });
    let nextRow = null;
    if (next) {
      nextRow = await tx.followUp.create({
        data: { ...next, clientId: existing.clientId, enquiryId: existing.enquiryId, createdById: req.user.id },
        include,
      });
    }
    return { completed: done, next: nextRow };
  });
  res.json({ success: true, data: result });
});

const remove = asyncHandler(async (req, res) => {
  await prisma.followUp.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: 'Follow-up deleted' });
});

module.exports = { list, getOne, create, update, complete, remove };
