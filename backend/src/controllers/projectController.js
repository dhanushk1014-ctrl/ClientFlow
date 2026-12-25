const prisma = require('../utils/prisma');
const storage = require('../services/storageService');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { projectWhere } = require('../services/filters');
const { projectProgressMap, milestoneProgressMap, toProgress } = require('../services/progressService');

const SORTABLE = ['createdAt', 'title', 'deadline', 'priority', 'status', 'startDate'];
const listInclude = {
  client: { select: { id: true, companyName: true, status: true } },
  serviceCategory: true,
};

const isOverdue = (p, now = new Date()) => !!p.deadline && p.status !== 'COMPLETED' && p.deadline < now;

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const now = new Date();
  const where = projectWhere(req.query, now);
  const [total, rows] = await Promise.all([
    prisma.project.count({ where }),
    prisma.project.findMany({ where, orderBy: parseSort(req.query, SORTABLE, 'createdAt'), skip: pg.skip, take: pg.take, include: listInclude }),
  ]);
  const progress = await projectProgressMap(rows.map((p) => p.id));
  const data = rows.map((p) => ({ ...p, progress: progress.get(p.id), isOverdue: isOverdue(p, now) }));
  res.json({ success: true, ...paginated(data, total, pg) });
});

const options = asyncHandler(async (req, res) => {
  const rows = await prisma.project.findMany({
    orderBy: { title: 'asc' },
    select: { id: true, title: true, status: true, client: { select: { id: true, companyName: true } } },
  });
  res.json({ success: true, data: rows });
});

const getOne = asyncHandler(async (req, res) => {
  const project = await prisma.project.findUnique({
    where: { id: req.params.id },
    include: {
      ...listInclude,
      client: true,
      milestones: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
      tasks: {
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        include: { assignedTo: { select: { id: true, name: true } }, milestone: { select: { id: true, title: true } } },
      },
      documents: { orderBy: { createdAt: 'desc' }, include: { uploadedBy: { select: { id: true, name: true } } } },
    },
  });
  if (!project) throw new ApiError(404, 'Project not found');

  const now = new Date();
  const mProgress = await milestoneProgressMap(project.milestones.map((m) => m.id));
  const completed = project.tasks.filter((t) => t.status === 'COMPLETED').length;
  res.json({
    success: true,
    data: {
      ...project,
      progress: toProgress(project.tasks.length, completed),
      isOverdue: isOverdue(project, now),
      milestones: project.milestones.map((m) => ({ ...m, progress: mProgress.get(m.id), isOverdue: !!m.dueDate && m.status !== 'COMPLETED' && m.dueDate < now })),
      tasks: project.tasks.map((t) => ({ ...t, isOverdue: !!t.dueDate && t.status !== 'COMPLETED' && t.dueDate < now })),
    },
  });
});

function checkDates(startDate, deadline) {
  if (startDate && deadline && deadline < startDate) throw new ApiError(400, 'Deadline cannot be earlier than the start date');
}

const create = asyncHandler(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: req.body.clientId } });
  if (!client) throw new ApiError(404, 'Client not found');
  if (client.status === 'ARCHIVED') throw new ApiError(409, 'Cannot create a project for an archived client. Restore the client first.');
  checkDates(req.body.startDate, req.body.deadline);

  const data = { ...req.body };
  if (data.status === 'COMPLETED') data.completedAt = new Date();
  const project = await prisma.project.create({ data, include: listInclude });
  res.status(201).json({ success: true, data: project });
});

const update = asyncHandler(async (req, res) => {
  const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Project not found');

  if (req.body.clientId && req.body.clientId !== existing.clientId) {
    const client = await prisma.client.findUnique({ where: { id: req.body.clientId } });
    if (!client) throw new ApiError(404, 'Client not found');
    if (client.status === 'ARCHIVED') throw new ApiError(409, 'Cannot move a project to an archived client');
  }
  checkDates(req.body.startDate === undefined ? existing.startDate : req.body.startDate, req.body.deadline === undefined ? existing.deadline : req.body.deadline);

  const data = { ...req.body };
  if (data.status) data.completedAt = data.status === 'COMPLETED' ? existing.completedAt || new Date() : null;
  const project = await prisma.project.update({ where: { id: existing.id }, data, include: listInclude });
  res.json({ success: true, data: project });
});

const remove = asyncHandler(async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: req.params.id }, include: { documents: { select: { storedName: true } } } });
  if (!project) throw new ApiError(404, 'Project not found');
  await prisma.project.delete({ where: { id: project.id } }); // milestones, tasks, documents cascade
  // Remove stored files after the DB delete succeeded
  await Promise.allSettled(project.documents.map((d) => storage.remove(d.storedName)));
  res.json({ success: true, message: 'Project deleted' });
});

module.exports = { list, options, getOne, create, update, remove };
