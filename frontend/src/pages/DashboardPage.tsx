import { AlertTriangle, Archive, CalendarClock, CheckCircle2, FolderKanban, Inbox, ListChecks, PauseCircle, PhoneCall, RefreshCw, TimerOff, UserCheck, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { Card, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, StatCard } from '../components/common';
import { dashboardApi } from '../services/endpoints';
import { errorMessage } from '../services/api';
import type { DashboardData } from '../types';
import { CHART_COLORS, daysUntil, formatDate, formatDateTime, label } from '../utils/format';

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    dashboardApi
      .get()
      .then(setData)
      .catch((e) => setError(errorMessage(e, 'Could not load the dashboard')))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  if (loading && !data) return <PageLoader text="Loading dashboard…" />;
  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const { stats, charts } = data;
  const projectTotal = charts.projectStatus.reduce((s, x) => s + x.count, 0);
  const enquiryTotal = charts.enquiryStatus.reduce((s, x) => s + x.count, 0);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Live figures from your database · updated ${formatDateTime(data.generatedAt)}`}
        actions={
          <Button variant="secondary" onClick={load} loading={loading} icon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total clients" value={stats.totalClients} icon={<Users className="h-6 w-6" />} to="/clients" />
        <StatCard label="Active clients" value={stats.activeClients} icon={<UserCheck className="h-6 w-6" />} tone="green" to="/clients" />
        <StatCard label="Archived clients" value={stats.archivedClients} icon={<Archive className="h-6 w-6" />} tone="slate" to="/clients" />
        <StatCard label="New enquiries" value={stats.newEnquiries} icon={<Inbox className="h-6 w-6" />} tone="blue" to="/enquiries" />
        <StatCard label="Pending follow-ups" value={stats.pendingFollowUps} icon={<PhoneCall className="h-6 w-6" />} tone="amber" to="/follow-ups" hint={stats.overdueFollowUps ? `${stats.overdueFollowUps} overdue` : undefined} />
        <StatCard label="Active projects" value={stats.activeProjects} icon={<FolderKanban className="h-6 w-6" />} tone="purple" to="/projects" />
        <StatCard label="Completed projects" value={stats.completedProjects} icon={<CheckCircle2 className="h-6 w-6" />} tone="green" to="/projects" />
        <StatCard label="On-hold projects" value={stats.onHoldProjects} icon={<PauseCircle className="h-6 w-6" />} tone="amber" to="/projects" />
        <StatCard label="Overdue projects" value={stats.overdueProjects} icon={<TimerOff className="h-6 w-6" />} tone="red" to="/projects" />
        <StatCard label="Open tasks" value={stats.openTasks} icon={<ListChecks className="h-6 w-6" />} tone="blue" to="/tasks" />
        <StatCard label="Overdue tasks" value={stats.overdueTasks} icon={<AlertTriangle className="h-6 w-6" />} tone="red" to="/tasks" />
        <StatCard label="Upcoming deadlines (14d)" value={data.upcomingDeadlines.length} icon={<CalendarClock className="h-6 w-6" />} tone="amber" to="/projects" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Projects by status">
          {projectTotal === 0 ? (
            <EmptyState title="No projects yet" description="Create a project to see the status breakdown." />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={charts.projectStatus.filter((d) => d.count > 0).map((d) => ({ ...d, name: label(d.status) }))} dataKey="count" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={2}>
                    {charts.projectStatus.filter((d) => d.count > 0).map((d) => (
                      <Cell key={d.status} fill={CHART_COLORS[d.status]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card title="Enquiries by status">
          {enquiryTotal === 0 ? (
            <EmptyState title="No enquiries yet" description="Record an enquiry to see the pipeline." />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.enquiryStatus.map((d) => ({ ...d, name: label(d.status) }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                  <YAxis allowDecimals={false} />
                  <Tooltip cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="count" name="Enquiries" radius={[6, 6, 0, 0]}>
                    {charts.enquiryStatus.map((d) => (
                      <Cell key={d.status} fill={CHART_COLORS[d.status]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Recent enquiries" actions={<Link to="/enquiries" className="link text-xs">View all</Link>} padded={false}>
          {data.recentEnquiries.length === 0 ? (
            <EmptyState title="No enquiries yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentEnquiries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link to={`/enquiries/${e.id}`} className="link block truncate">{e.title}</Link>
                    <p className="truncate text-xs text-slate-500">{e.companyName} · {label(e.source)} · {formatDate(e.enquiryDate)}</p>
                  </div>
                  <Badge value={e.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recent projects" actions={<Link to="/projects" className="link text-xs">View all</Link>} padded={false}>
          {data.recentProjects.length === 0 ? (
            <EmptyState title="No projects yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentProjects.map((p) => (
                <li key={p.id} className="space-y-2 px-5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/projects/${p.id}`} className="link block truncate">{p.title}</Link>
                      <p className="truncate text-xs text-slate-500">{p.client.companyName}</p>
                    </div>
                    <Badge value={p.status} />
                  </div>
                  <ProgressBar percent={p.progress.percent} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Upcoming deadlines" padded={false}>
          {data.upcomingDeadlines.length === 0 ? (
            <EmptyState title="No deadlines in the next 14 days" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.upcomingDeadlines.map((p) => {
                const d = daysUntil(p.deadline);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <Link to={`/projects/${p.id}`} className="link block truncate">{p.title}</Link>
                      <p className="truncate text-xs text-slate-500">{p.client.companyName} · {formatDate(p.deadline)}</p>
                    </div>
                    <span className="whitespace-nowrap text-xs font-medium text-amber-600">{d === 0 ? 'Today' : `in ${d}d`}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="Overdue tasks" actions={<Link to="/tasks" className="link text-xs">View all</Link>} padded={false}>
          {data.overdueTasks.length === 0 ? (
            <EmptyState title="No overdue tasks" description="Everything is on schedule." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.overdueTasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{t.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      <Link to={`/projects/${t.project.id}`} className="hover:underline">{t.project.title}</Link> · {t.assignedTo?.name ?? 'Unassigned'}
                    </p>
                  </div>
                  <span className="whitespace-nowrap text-xs font-medium text-red-600">{formatDate(t.dueDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Follow-ups" actions={<Link to="/follow-ups" className="link text-xs">View all</Link>} padded={false}>
          {data.overdueFollowUps.length === 0 && data.upcomingFollowUps.length === 0 ? (
            <EmptyState title="No pending follow-ups" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.overdueFollowUps.slice(0, 4).map((f) => (
                <li key={f.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-800">{f.client?.companyName ?? f.enquiry?.title}</p>
                    <Badge value="OVERDUE" text="Overdue" />
                  </div>
                  <p className="truncate text-xs text-slate-500">{formatDateTime(f.followUpDate)} · {f.nextAction || f.notes}</p>
                </li>
              ))}
              {data.upcomingFollowUps.slice(0, 4).map((f) => (
                <li key={f.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-800">{f.client?.companyName ?? f.enquiry?.title}</p>
                    <Badge value="PENDING" text="Upcoming" />
                  </div>
                  <p className="truncate text-xs text-slate-500">{formatDateTime(f.followUpDate)} · {f.nextAction || f.notes}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
