const prisma = require('../utils/prisma');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { clientWhere } = require('../services/filters');
const { projectProgressMap } = require('../services/progressService');

const SORTABLE = ['companyName', 'contactPerson', 'createdAt', 'status'];

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const where = clientWhere(req.query);
  const [total, rows] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy: parseSort(req.query, SORTABLE, 'createdAt'),
      skip: pg.skip,
      take: pg.take,
      include: { _count: { select: { projects: true, enquiries: true } } },
    }),
  ]);
  res.json({ success: true, ...paginated(rows, total, pg) });
});

/** Lightweight list for dropdowns (active clients only unless ?includeArchived=true) */
const options = asyncHandler(async (req, res) => {
  const rows = await prisma.client.findMany({
    where: req.query.includeArchived === 'true' ? {} : { status: 'ACTIVE' },
    orderBy: { companyName: 'asc' },
    select: { id: true, companyName: true, contactPerson: true, status: true },
  });
  res.json({ success: true, data: rows });
});

const getOne = asyncHandler(async (req, res) => {
  const client = await prisma.client.findUnique({
    where: { id: req.params.id },
    include: {
      enquiries: { orderBy: { enquiryDate: 'desc' }, include: { serviceCategory: true } },
      projects: { orderBy: { createdAt: 'desc' }, include: { serviceCategory: true } },
    },
  });
  if (!client) throw new ApiError(404, 'Client not found');

  const enquiryIds = client.enquiries.map((e) => e.id);
  const [followUps, progress] = await Promise.all([
    prisma.followUp.findMany({
      where: { OR: [{ clientId: client.id }, ...(enquiryIds.length ? [{ enquiryId: { in: enquiryIds } }] : [])] },
      orderBy: { followUpDate: 'desc' },
      include: { enquiry: { select: { id: true, title: true } } },
    }),
    projectProgressMap(client.projects.map((p) => p.id)),
  ]);
  client.projects = client.projects.map((p) => ({ ...p, progress: progress.get(p.id) }));
  res.json({ success: true, data: { ...client, followUps } });
});

async function assertNoDuplicate(data, ignoreId) {
  const dup = await prisma.client.findFirst({
    where: {
      id: ignoreId ? { not: ignoreId } : undefined,
      companyName: { equals: data.companyName, mode: 'insensitive' },
      email: { equals: data.email, mode: 'insensitive' },
    },
  });
  if (dup) throw new ApiError(409, 'A client with this company name and email already exists', undefined, 'DUPLICATE_CLIENT');
}

const create = asyncHandler(async (req, res) => {
  await assertNoDuplicate(req.body);
  const client = await prisma.client.create({ data: req.body });
  res.status(201).json({ success: true, data: client });
});

const update = asyncHandler(async (req, res) => {
  const existing = await prisma.client.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Client not found');
  await assertNoDuplicate({ companyName: req.body.companyName ?? existing.companyName, email: req.body.email ?? existing.email }, existing.id);
  const client = await prisma.client.update({ where: { id: existing.id }, data: req.body });
  res.json({ success: true, data: client });
});

const setStatus = (status) =>
  asyncHandler(async (req, res) => {
    const client = await prisma.client.update({ where: { id: req.params.id }, data: { status } });
    res.json({ success: true, data: client, message: status === 'ARCHIVED' ? 'Client archived' : 'Client restored' });
  });

module.exports = { list, options, getOne, create, update, archive: setStatus('ARCHIVED'), restore: setStatus('ACTIVE') };
