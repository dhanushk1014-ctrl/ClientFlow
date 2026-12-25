const prisma = require('../utils/prisma');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { enquiryWhere } = require('../services/filters');

const SORTABLE = ['enquiryDate', 'title', 'companyName', 'status', 'createdAt'];
const include = { serviceCategory: true, client: { select: { id: true, companyName: true } } };

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const where = enquiryWhere(req.query);
  const [total, rows] = await Promise.all([
    prisma.enquiry.count({ where }),
    prisma.enquiry.findMany({ where, orderBy: parseSort(req.query, SORTABLE, 'enquiryDate'), skip: pg.skip, take: pg.take, include }),
  ]);
  res.json({ success: true, ...paginated(rows, total, pg) });
});

const options = asyncHandler(async (req, res) => {
  const rows = await prisma.enquiry.findMany({
    where: { clientId: null },
    orderBy: { enquiryDate: 'desc' },
    select: { id: true, title: true, companyName: true, status: true },
  });
  res.json({ success: true, data: rows });
});

const getOne = asyncHandler(async (req, res) => {
  const enquiry = await prisma.enquiry.findUnique({
    where: { id: req.params.id },
    include: { ...include, followUps: { orderBy: { followUpDate: 'desc' } } },
  });
  if (!enquiry) throw new ApiError(404, 'Enquiry not found');
  res.json({ success: true, data: enquiry });
});

const create = asyncHandler(async (req, res) => {
  const data = { ...req.body };
  if (!data.enquiryDate) delete data.enquiryDate;
  const enquiry = await prisma.enquiry.create({ data, include });
  res.status(201).json({ success: true, data: enquiry });
});

const update = asyncHandler(async (req, res) => {
  const existing = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Enquiry not found');
  if (existing.clientId && req.body.status && req.body.status !== 'CONFIRMED') {
    throw new ApiError(409, 'This enquiry has already been converted to a client, so its status cannot be changed back');
  }
  const data = { ...req.body };
  if (data.enquiryDate === null) delete data.enquiryDate;
  const enquiry = await prisma.enquiry.update({ where: { id: existing.id }, data, include });
  res.json({ success: true, data: enquiry });
});

const remove = asyncHandler(async (req, res) => {
  const existing = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Enquiry not found');
  if (existing.clientId) throw new ApiError(409, 'A converted enquiry cannot be deleted because it is part of a client\'s history');
  await prisma.enquiry.delete({ where: { id: existing.id } }); // follow-ups cascade
  res.json({ success: true, message: 'Enquiry deleted' });
});

/**
 * Convert a CONFIRMED enquiry into a client.
 *  - Already converted            -> 409
 *  - Similar client already exists -> 409 DUPLICATE_CLIENT with the matches, unless the caller
 *    chooses `linkToClientId` (use the existing client) or `forceCreate` (create a separate one).
 */
const convert = asyncHandler(async (req, res) => {
  const { linkToClientId, forceCreate } = req.body;
  const enquiry = await prisma.enquiry.findUnique({ where: { id: req.params.id }, include: { serviceCategory: true } });
  if (!enquiry) throw new ApiError(404, 'Enquiry not found');
  if (enquiry.clientId) throw new ApiError(409, 'This enquiry has already been converted to a client', undefined, 'ALREADY_CONVERTED');
  if (enquiry.status !== 'CONFIRMED') throw new ApiError(400, 'Only enquiries with status "Confirmed" can be converted to a client');

  let clientId = linkToClientId;

  if (clientId) {
    const target = await prisma.client.findUnique({ where: { id: clientId } });
    if (!target) throw new ApiError(404, 'The selected client no longer exists');
  } else {
    const matches = await prisma.client.findMany({
      where: {
        OR: [
          { email: { equals: enquiry.email, mode: 'insensitive' } },
          { companyName: { equals: enquiry.companyName, mode: 'insensitive' } },
        ],
      },
      select: { id: true, companyName: true, contactPerson: true, email: true, status: true },
    });
    const exact = matches.find(
      (m) => m.email.toLowerCase() === enquiry.email.toLowerCase() && m.companyName.toLowerCase() === enquiry.companyName.toLowerCase()
    );
    if (matches.length && (!forceCreate || exact)) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_CLIENT',
        message: exact
          ? 'A client with the same company and email already exists. Link this enquiry to that client instead.'
          : 'A similar client already exists. Link to it or choose to create a new client anyway.',
        canForceCreate: !exact,
        matches,
      });
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    if (!clientId) {
      const requirements = [enquiry.serviceCategory?.name, enquiry.description].filter(Boolean).join(' – ');
      const client = await tx.client.create({
        data: {
          companyName: enquiry.companyName,
          contactPerson: enquiry.contactPerson,
          email: enquiry.email,
          phone: enquiry.phone,
          serviceRequirements: requirements || null,
          notes: `Created from enquiry: ${enquiry.title}`,
        },
      });
      clientId = client.id;
    }
    const updated = await tx.enquiry.update({ where: { id: enquiry.id }, data: { clientId, convertedAt: new Date() } });
    // Keep the conversation history visible on the client profile
    await tx.followUp.updateMany({ where: { enquiryId: enquiry.id, clientId: null }, data: { clientId } });
    const client = await tx.client.findUnique({ where: { id: clientId } });
    return { client, enquiry: updated };
  });

  res.status(201).json({ success: true, message: 'Enquiry converted to client', data: result });
});

module.exports = { list, options, getOne, create, update, remove, convert };
