const prisma = require('../utils/prisma');

/** { total, completed, percent } */
function toProgress(total, completed) {
  return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) };
}

/** Task progress for many projects at once -> Map(projectId -> progress) */
async function projectProgressMap(projectIds) {
  const map = new Map(projectIds.map((id) => [id, toProgress(0, 0)]));
  if (!projectIds.length) return map;
  const rows = await prisma.task.groupBy({
    by: ['projectId', 'status'],
    where: { projectId: { in: projectIds } },
    _count: { _all: true },
  });
  const totals = {};
  rows.forEach((r) => {
    const t = (totals[r.projectId] ||= { total: 0, completed: 0 });
    t.total += r._count._all;
    if (r.status === 'COMPLETED') t.completed += r._count._all;
  });
  Object.entries(totals).forEach(([id, t]) => map.set(id, toProgress(t.total, t.completed)));
  return map;
}

async function milestoneProgressMap(milestoneIds) {
  const map = new Map(milestoneIds.map((id) => [id, toProgress(0, 0)]));
  if (!milestoneIds.length) return map;
  const rows = await prisma.task.groupBy({
    by: ['milestoneId', 'status'],
    where: { milestoneId: { in: milestoneIds } },
    _count: { _all: true },
  });
  const totals = {};
  rows.forEach((r) => {
    const t = (totals[r.milestoneId] ||= { total: 0, completed: 0 });
    t.total += r._count._all;
    if (r.status === 'COMPLETED') t.completed += r._count._all;
  });
  Object.entries(totals).forEach(([id, t]) => map.set(id, toProgress(t.total, t.completed)));
  return map;
}

/**
 * Keeps derived state consistent after any task change:
 *  - milestone status follows its tasks (all done -> COMPLETED, some started -> IN_PROGRESS, none -> PENDING)
 *  - a PLANNING project moves to IN_PROGRESS as soon as work starts
 */
async function syncAfterTaskChange(projectId, milestoneIds = []) {
  const ids = [...new Set(milestoneIds.filter(Boolean))];
  if (ids.length) {
    const rows = await prisma.task.groupBy({
      by: ['milestoneId', 'status'],
      where: { milestoneId: { in: ids } },
      _count: { _all: true },
    });
    for (const id of ids) {
      const mine = rows.filter((r) => r.milestoneId === id);
      const total = mine.reduce((s, r) => s + r._count._all, 0);
      const completed = mine.filter((r) => r.status === 'COMPLETED').reduce((s, r) => s + r._count._all, 0);
      const started = mine.filter((r) => r.status !== 'TODO').reduce((s, r) => s + r._count._all, 0);
      if (total === 0) continue; // empty milestones keep whatever status the user set
      const status = completed === total ? 'COMPLETED' : started > 0 ? 'IN_PROGRESS' : 'PENDING';
      await prisma.milestone.update({ where: { id }, data: { status } });
    }
  }

  const started = await prisma.task.count({ where: { projectId, status: { not: 'TODO' } } });
  if (started > 0) {
    await prisma.project.updateMany({ where: { id: projectId, status: 'PLANNING' }, data: { status: 'IN_PROGRESS' } });
  }
}

module.exports = { toProgress, projectProgressMap, milestoneProgressMap, syncAfterTaskChange };
