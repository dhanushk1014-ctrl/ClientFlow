const prisma = require('../utils/prisma');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { milestoneProgressMap } = require('../services/progressService');

const withProgress = async (rows) => {
  const map = await milestoneProgressMap(rows.map((m) => m.id));
  const now = new Date();
  return rows.map((m) => ({ ...m, progress: map.get(m.id), isOverdue: !!m.dueDate && m.status !== 'COMPLETED' && m.dueDate < now }));
};

const listForProject = asyncHandler(async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: req.params.projectId }, select: { id: true } });
  if (!project) throw new ApiError(404, 'Project not found');
  const rows = await prisma.milestone.findMany({ where: { projectId: project.id }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] });
  res.json({ success: true, data: await withProgress(rows) });
});

/** All milestones across projects (Tasks & Milestones page) */
const listAll = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.projectId) where.projectId = req.query.projectId;
  if (req.query.status) where.status = req.query.status;
  const rows = await prisma.milestone.findMany({
    where,
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    include: { project: { select: { id: true, title: true, client: { select: { companyName: true } } } } },
  });
  res.json({ success: true, data: await withProgress(rows) });
});

const create = asyncHandler(async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: req.params.projectId }, select: { id: true } });
  if (!project) throw new ApiError(404, 'Project not found');
  const milestone = await prisma.milestone.create({ data: { ...req.body, projectId: project.id } });
  res.status(201).json({ success: true, data: milestone });
});

const update = asyncHandler(async (req, res) => {
  const milestone = await prisma.milestone.update({ where: { id: req.params.id }, data: req.body });
  res.json({ success: true, data: milestone });
});

// Tasks under a deleted milestone are kept (their milestone link is cleared) so no work is lost.
const remove = asyncHandler(async (req, res) => {
  await prisma.milestone.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: 'Milestone deleted. Its tasks were kept on the project.' });
});

module.exports = { listForProject, listAll, create, update, remove };
