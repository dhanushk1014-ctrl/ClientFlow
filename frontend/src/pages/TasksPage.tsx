import clsx from 'clsx';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, SearchInput, Tabs } from '../components/common';
import DataTable, { type Column } from '../components/DataTable';
import { FilterDate, FilterSelect } from '../components/Form';
import MilestoneForm from '../components/forms/MilestoneForm';
import TaskForm from '../components/forms/TaskForm';
import { ConfirmDialog } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import { useList } from '../hooks/useList';
import { useUsers } from '../hooks/useLookups';
import { errorMessage } from '../services/api';
import { milestonesApi, projectsApi, tasksApi } from '../services/endpoints';
import type { Milestone, Task } from '../types';
import { MILESTONE_STATUSES, PRIORITIES, TASK_STATUSES, formatDate, options } from '../utils/format';
import { useEffect, useCallback } from 'react';

type Tab = 'tasks' | 'milestones';
const TASK_INITIAL = { q: '', projectId: '', status: '', priority: '', assignedToId: '', from: '', to: '', overdue: false, mine: false };

export default function TasksPage() {
  const [tab, setTab] = useState<Tab>('tasks');
  return (
    <>
      <PageHeader title="Tasks & Milestones" subtitle="Work across all projects" />
      <Tabs<Tab> active={tab} onChange={setTab} tabs={[{ id: 'tasks', label: 'Tasks' }, { id: 'milestones', label: 'Milestones' }]} />
      {tab === 'tasks' ? <TasksTab /> : <MilestonesTab />}
    </>
  );
}

function useProjectOptions() {
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    projectsApi.options().then(setProjects).catch(() => undefined);
  }, []);
  return projects;
}

function TasksTab() {
  const { isAdmin } = useAuth();
  const users = useUsers();
  const projects = useProjectOptions();
  const list = useList<Task>(tasksApi.list, TASK_INITIAL);
  const [editing, setEditing] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const filtered = Object.values(list.filters).some(Boolean);

  const toggle = async (t: Task) => {
    try {
      await tasksApi.setStatus(t.id, t.status === 'COMPLETED' ? 'TODO' : 'COMPLETED');
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: Column<Task>[] = [
    { header: '', className: 'w-10', cell: (t) => <input type="checkbox" checked={t.status === 'COMPLETED'} onChange={() => toggle(t)} aria-label={`Mark ${t.title} as completed`} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" /> },
    {
      header: 'Task',
      cell: (t) => (
        <div className="min-w-0">
          <p className={clsx('max-w-[260px] truncate font-medium', t.status === 'COMPLETED' ? 'text-slate-400 line-through' : 'text-slate-800')}>{t.title}</p>
          <p className="truncate text-xs text-slate-500">{t.milestone?.title ?? 'No milestone'}</p>
        </div>
      ),
    },
    { header: 'Project', cell: (t) => (t.project ? <Link to={`/projects/${t.project.id}`} className="link">{t.project.title}</Link> : '—'), hideOnMobile: true },
    { header: 'Assignee', cell: (t) => t.assignedTo?.name ?? 'Unassigned', hideOnMobile: true },
    { header: 'Priority', cell: (t) => <Badge value={t.priority} /> },
    { header: 'Status', cell: (t) => <Badge value={t.status} /> },
    { header: 'Due', cell: (t) => <span className={clsx('whitespace-nowrap', t.isOverdue && 'font-medium text-red-600')}>{formatDate(t.dueDate)}{t.isOverdue && ' (overdue)'}</span> },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (t) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(t); setFormOpen(true); }} aria-label={`Edit ${t.title}`} />
          {isAdmin && <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(t)} aria-label={`Delete ${t.title}`} />}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput className="w-full sm:w-64" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search tasks…" />
        <FilterSelect value={String(list.filters.projectId)} onChange={(v) => list.setFilter('projectId', v)} placeholder="All projects" options={projects.map((p) => ({ value: p.id, label: p.title }))} />
        <FilterSelect value={String(list.filters.status)} onChange={(v) => list.setFilter('status', v)} placeholder="All statuses" options={options(TASK_STATUSES)} />
        <FilterSelect value={String(list.filters.priority)} onChange={(v) => list.setFilter('priority', v)} placeholder="All priorities" options={options(PRIORITIES)} />
        <FilterSelect value={String(list.filters.assignedToId)} onChange={(v) => list.setFilter('assignedToId', v)} placeholder="Any assignee" options={users.map((u) => ({ value: u.id, label: u.name }))} />
        <FilterDate label="Due from" value={String(list.filters.from)} onChange={(v) => list.setFilter('from', v)} />
        <FilterDate label="to" value={String(list.filters.to)} onChange={(v) => list.setFilter('to', v)} />
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={!!list.filters.overdue} onChange={(e) => list.setFilter('overdue', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Overdue</label>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={!!list.filters.mine} onChange={(e) => list.setFilter('mine', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> My tasks</label>
        {filtered && <Button variant="ghost" onClick={list.reset}>Clear filters</Button>}
        <Button className="ml-auto" icon={<Plus className="h-4 w-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>Add task</Button>
      </div>
      <DataTable
        columns={columns}
        rows={list.data}
        rowKey={(t) => t.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        meta={list.meta}
        onPage={list.setPage}
        emptyTitle={filtered ? 'No tasks match your filters' : 'No tasks yet'}
        emptyDescription={filtered ? 'Try changing or clearing the filters.' : 'Add tasks to projects to track the work.'}
      />
      <TaskForm open={formOpen} task={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); list.reload(); }} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete task?"
        message={<>Task <b>{deleting?.title}</b> will be removed and project progress recalculated.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await tasksApi.remove(deleting!.id);
            toast.success('Task deleted');
            list.reload();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function MilestonesTab() {
  const { isAdmin } = useAuth();
  const projects = useProjectOptions();
  const [filters, setFilters] = useState({ projectId: '', status: '' });
  const [rows, setRows] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Milestone | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    milestonesApi.list(filters).then((r) => { setRows(r); setError(null); }).catch((e) => setError(errorMessage(e))).finally(() => setLoading(false));
  }, [filters]);
  useEffect(load, [load]);

  if (loading && !rows.length) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterSelect value={filters.projectId} onChange={(v) => setFilters((f) => ({ ...f, projectId: v }))} placeholder="All projects" options={projects.map((p) => ({ value: p.id, label: p.title }))} />
        <FilterSelect value={filters.status} onChange={(v) => setFilters((f) => ({ ...f, status: v }))} placeholder="All statuses" options={options(MILESTONE_STATUSES)} />
        <Button className="ml-auto" icon={<Plus className="h-4 w-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>Add milestone</Button>
      </div>
      {rows.length === 0 ? (
        <div className="card"><EmptyState title="No milestones found" description="Add milestones to break projects into phases." /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((m) => (
            <div key={m.id} className="card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-slate-900">{m.title}</h3>
                  {m.project && <Link to={`/projects/${m.project.id}`} className="link block truncate text-xs">{m.project.title}</Link>}
                </div>
                <Badge value={m.status} />
              </div>
              <ProgressBar percent={m.progress.percent} />
              <p className="text-xs text-slate-500">{m.progress.completed}/{m.progress.total} tasks · Due <span className={m.isOverdue ? 'font-medium text-red-600' : ''}>{formatDate(m.dueDate)}</span></p>
              <div className="mt-auto flex justify-end gap-1">
                <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(m); setFormOpen(true); }} aria-label={`Edit ${m.title}`} />
                {isAdmin && <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(m)} aria-label={`Delete ${m.title}`} />}
              </div>
            </div>
          ))}
        </div>
      )}
      <MilestoneForm open={formOpen} milestone={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete milestone?"
        message={<>Milestone <b>{deleting?.title}</b> will be deleted. Its tasks are kept on the project.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await milestonesApi.remove(deleting!.id);
            toast.success('Milestone deleted');
            load();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
