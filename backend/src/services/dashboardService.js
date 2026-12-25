const prisma = require('../utils/prisma');
const { projectProgressMap } = require('./progressService');

const DAY = 24 * 60 * 60 * 1000;

/** Every figure is calculated live from PostgreSQL – nothing is hardcoded. */
async function getDashboard() {
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * DAY);
  const notDone = { not: 'COMPLETED' };

  const [
    totalClients,
    activeClients,
    archivedClients,
    newEnquiries,
    pendingFollowUps,
    overdueFollowUpCount,
    activeProjects,
    completedProjects,
    onHoldProjects,
    overdueProjects,
    openTasks,
    overdueTaskCount,
    projectStatusRows,
    enquiryStatusRows,
    enquirySourceRows,
    recentEnquiries,
    recentProjects,
    upcomingDeadlines,
    overdueTasks,
    overdueFollowUps,
    upcomingFollowUps,
  ] = await Promise.all([
    prisma.client.count(),
    prisma.client.count({ where: { status: 'ACTIVE' } }),
    prisma.client.count({ where: { status: 'ARCHIVED' } }),
    prisma.enquiry.count({ where: { status: 'NEW' } }),
    prisma.followUp.count({ where: { status: 'PENDING' } }),
    prisma.followUp.count({ where: { status: 'PENDING', followUpDate: { lt: now } } }),
    // "Active" = work that is not finished and not paused
    prisma.project.count({ where: { status: { in: ['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW'] } } }),
    prisma.project.count({ where: { status: 'COMPLETED' } }),
    prisma.project.count({ where: { status: 'ON_HOLD' } }),
    prisma.project.count({ where: { status: notDone, deadline: { lt: now } } }),
    prisma.task.count({ where: { status: notDone } }),
    prisma.task.count({ where: { status: notDone, dueDate: { lt: now } } }),
    prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.enquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.enquiry.groupBy({ by: ['source'], _count: { _all: true } }),
    prisma.enquiry.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, companyName: true, status: true, source: true, enquiryDate: true },
    }),
    prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, status: true, priority: true, deadline: true, client: { select: { id: true, companyName: true } } },
    }),
    prisma.project.findMany({
      where: { status: notDone, deadline: { gte: now, lte: in14Days } },
      orderBy: { deadline: 'asc' },
      take: 8,
      select: { id: true, title: true, status: true, priority: true, deadline: true, client: { select: { id: true, companyName: true } } },
    }),
    prisma.task.findMany({
      where: { status: notDone, dueDate: { lt: now } },
      orderBy: { dueDate: 'asc' },
      take: 8,
      select: {
        id: true,
        title: true,
        dueDate: true,
        priority: true,
        project: { select: { id: true, title: true } },
        assignedTo: { select: { id: true, name: true } },
      },
    }),
    prisma.followUp.findMany({
      where: { status: 'PENDING', followUpDate: { lt: now } },
      orderBy: { followUpDate: 'asc' },
      take: 8,
      select: followUpSelect,
    }),
    prisma.followUp.findMany({
      where: { status: 'PENDING', followUpDate: { gte: now } },
      orderBy: { followUpDate: 'asc' },
      take: 8,
      select: followUpSelect,
    }),
  ]);

  // Attach progress to the project lists
  const ids = [...new Set([...recentProjects, ...upcomingDeadlines].map((p) => p.id))];
  const progress = await projectProgressMap(ids);
  const withProgress = (p) => ({ ...p, progress: progress.get(p.id) });

  const fill = (rows, key, keys) =>
    keys.map((k) => ({ [key]: k, count: rows.find((r) => r[key] === k)?._count._all || 0 }));

  return {
    generatedAt: now,
    stats: {
      totalClients,
      activeClients,
      archivedClients,
      newEnquiries,
      pendingFollowUps,
      overdueFollowUps: overdueFollowUpCount,
      activeProjects,
      completedProjects,
      onHoldProjects,
      overdueProjects,
      openTasks,
      overdueTasks: overdueTaskCount,
    },
    charts: {
      projectStatus: fill(projectStatusRows, 'status', ['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD']),
      enquiryStatus: fill(enquiryStatusRows, 'status', ['NEW', 'CONTACTED', 'FOLLOW_UP_REQUIRED', 'CONFIRMED', 'REJECTED']),
      enquirySource: fill(enquirySourceRows, 'source', ['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'EMAIL', 'PHONE', 'OTHER']),
    },
    recentEnquiries,
    recentProjects: recentProjects.map(withProgress),
    upcomingDeadlines: upcomingDeadlines.map(withProgress),
    overdueTasks,
    overdueFollowUps,
    upcomingFollowUps,
  };
}

const followUpSelect = {
  id: true,
  followUpDate: true,
  method: true,
  nextAction: true,
  notes: true,
  client: { select: { id: true, companyName: true } },
  enquiry: { select: { id: true, title: true, companyName: true } },
};

module.exports = { getDashboard };
