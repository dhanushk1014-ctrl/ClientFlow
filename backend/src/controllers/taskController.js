const prisma = require('../utils/prisma');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { taskWhere } = require('../services/filters');
const { syncAfterTaskChange } = require('../services/progressService');

const SORTABLE = ['dueDate', 'createdAt', 'title', 'priority', 'status'];
const include = {
  project: { select: { id: true, title: true, client: { select: { companyName: true } } } },
  milestone: { select: { id: true, title: true } },
  assignedTo: { select: { id: true, name: true } },
};
const decorate = (t, now = new Date()) => ({ ...t, isOverdue: !!t.dueDate && t.status !== 'COMPLETED' && t.dueDate < now });

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const now = new Date();
  const where = taskWhere(req.query, now, req.user.id);
  const [total, rows] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({ where, orderBy: parseSort(req.query, SORTABLE, 'dueDate'), skip: pg.skip, take: pg.take, include }),
  ]);
  res.json({ success: true, ...paginated(rows.map((t) => decorate(t, now)), total, pg) });
});

const getOne = asyncHandler(async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id }, include });
  if (!task) throw new ApiError(404, 'Task not found');
  res.json({ success: true, data: decorate(task) });
});

/** Validates that the milestone belongs to the project and the assignee is an active user. */
async function checkRelations(projectId, milestoneId, assignedToId) {
  if (milestoneId) {
    const m = await prisma.milestone.findUnique({ where: { id: milestoneId } });
    if (!m || m.projectId !== projectId) throw new ApiError(400, 'The selected milestone does not belong to this project');
  }
  if (assignedToId) {
    const u = await prisma.user.findUnique({ where: { id: assignedToId } });
    if (!u || !u.isActive) throw new ApiError(400, 'The selected employee does not exist or is disabled');
  }
}

const create = asyncHandler(async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: req.body.projectId } });
  if (!project) throw new ApiError(404, 'Project not found');
  await checkRelations(project.id, req.body.milestoneId, req.body.assignedToId);

  const data = { ...req.body };
  if (data.status === 'COMPLETED') data.completedAt = new Date();
  const task = await prisma.task.create({ data, include });
  await syncAfterTaskChange(project.id, [task.milestoneId]);
  res.status(201).json({ success: true, data: decorate(task) });
});

const update = asyncHandler(async (req, res) => {
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Task not found');
  const milestoneId = req.body.milestoneId === undefined ? existing.milestoneId : req.body.milestoneId;
  await checkRelations(existing.projectId, milestoneId, req.body.assignedToId);

  const data = { ...req.body };
  if (data.status) data.completedAt = data.status === 'COMPLETED' ? existing.completedAt || new Date() : null;
  const task = await prisma.task.update({ where: { id: existing.id }, data, include });
  await syncAfterTaskChange(existing.projectId, [existing.milestoneId, task.milestoneId]);
  res.json({ success: true, data: decorate(task) });
});

const setStatus = asyncHandler(async (req, res) => {
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Task not found');
  const { status } = req.body;
  const task = await prisma.task.update({
    where: { id: existing.id },
    data: { status, completedAt: status === 'COMPLETED' ? existing.completedAt || new Date() : null },
    include,
  });
  await syncAfterTaskChange(existing.projectId, [existing.milestoneId]);
  res.json({ success: true, data: decorate(task) });
});

const remove = asyncHandler(async (req, res) => {
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Task not found');
  await prisma.task.delete({ where: { id: existing.id } });
  await syncAfterTaskChange(existing.projectId, [existing.milestoneId]);
  res.json({ success: true, message: 'Task deleted' });
});

module.exports = { list, getOne, create, update, setStatus, remove };
