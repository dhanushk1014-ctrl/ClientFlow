import clsx from 'clsx';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { Card, DetailItem, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, Tabs } from '../components/common';
import DocumentList from '../components/DocumentList';
import MilestoneForm from '../components/forms/MilestoneForm';
import ProjectForm from '../components/forms/ProjectForm';
import TaskForm from '../components/forms/TaskForm';
import { ConfirmDialog } from '../components/Modal';
import UploadDocument from '../components/UploadDocument';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../services/api';
import { milestonesApi, projectsApi, tasksApi } from '../services/endpoints';
import type { Milestone, ProjectDetail, Task } from '../types';
import { PRIORITIES, PROJECT_STATUSES, formatCurrency, formatDate, options } from '../utils/format';

type Tab = 'overview' | 'work' | 'documents';

export default function ProjectDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState<{ open: boolean; milestone: Milestone | null }>({ open: false, milestone: null });
  const [taskForm, setTaskForm] = useState<{ open: boolean; task: Task | null; milestoneId?: string }>({ open: false, task: null });
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState<Milestone | null>(null);

  const load = useCallback(() => {
    projectsApi.get(id).then((p) => { setProject(p); setError(null); }).catch((e) => setError(errorMessage(e, 'Could not load this project')));
  }, [id]);
  useEffect(load, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!project) return <PageLoader />;

  const quickUpdate = async (body: Record<string, unknown>, msg: string) => {
    try {
      await projectsApi.update(project.id, body);
      toast.success(msg);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const toggleTask = async (t: Task) => {
    try {
      await tasksApi.setStatus(t.id, t.status === 'COMPLETED' ? 'TODO' : 'COMPLETED');
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const setTaskStatus = async (t: Task, status: string) => {
    try {
      await tasksApi.setStatus(t.id, status);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const unassigned = project.tasks.filter((t) => !t.milestoneId);

  const TaskRow = ({ t }: { t: Task }) => (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <input type="checkbox" checked={t.status === 'COMPLETED'} onChange={() => toggleTask(t)} aria-label={`Mark ${t.title} as completed`} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
      <div className="min-w-0 flex-1">
        <p className={clsx('truncate text-sm font-medium', t.status === 'COMPLETED' ? 'text-slate-400 line-through' : 'text-slate-800')}>{t.title}</p>
        <p className="text-xs text-slate-500">
          {t.assignedTo?.name ?? 'Unassigned'} · Due <span className={t.isOverdue ? 'font-medium text-red-600' : ''}>{formatDate(t.dueDate)}</span>
        </p>
      </div>
      <Badge value={t.priority} />
      <select value={t.status} onChange={(e) => setTaskStatus(t, e.target.value)} aria-label={`Status of ${t.title}`} className="rounded-md border border-slate-200 bg-white py-1 pl-2 pr-6 text-xs focus:border-brand-500 focus:outline-none">
        <option value="TODO">To Do</option>
        <option value="IN_PROGRESS">In Progress</option>
        <option value="COMPLETED">Completed</option>
      </select>
      <div className="flex">
        <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setTaskForm({ open: true, task: t })} aria-label={`Edit ${t.title}`} />
        {isAdmin && <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeletingTask(t)} aria-label={`Delete ${t.title}`} />}
      </div>
    </li>
  );

  return (
    <>
      <PageHeader
        back={{ to: '/projects', label: 'All projects' }}
        title={project.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link to={`/clients/${project.client.id}`} className="link">{project.client.companyName}</Link>
            <Badge value={project.status} /> <Badge value={project.priority} />
            {project.isOverdue && <Badge value="OVERDUE" text="Overdue" />}
          </span>
        }
        actions={
          <>
            <select value={project.status} onChange={(e) => quickUpdate({ status: e.target.value }, 'Status updated')} aria-label="Project status" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200">
              {options(PROJECT_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={project.priority} onChange={(e) => quickUpdate({ priority: e.target.value }, 'Priority updated')} aria-label="Project priority" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200">
              {options(PRIORITIES).map((o) => <option key={o.value} value={o.value}>{o.label} priority</option>)}
            </select>
            <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>Edit</Button>
            {isAdmin && <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleteOpen(true)}>Delete</Button>}
          </>
        }
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Progress</p>
            <ProgressBar percent={project.progress.percent} className="mt-2" />
            <p className="mt-1 text-xs text-slate-500">{project.progress.completed} of {project.progress.total} tasks completed</p>
          </div>
          <DetailItem label="Start date">{formatDate(project.startDate)}</DetailItem>
          <DetailItem label="Deadline"><span className={project.isOverdue ? 'font-semibold text-red-600' : ''}>{formatDate(project.deadline)}</span></DetailItem>
          <DetailItem label="Budget">{formatCurrency(project.budget)}</DetailItem>
        </div>
      </Card>

      <Tabs<Tab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'work', label: 'Milestones & tasks', count: project.tasks.length },
          { id: 'documents', label: 'Documents', count: project.documents.length },
        ]}
      />

      {tab === 'overview' && (
        <Card title="Project details">
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailItem label="Service category">{project.serviceCategory?.name}</DetailItem>
            <DetailItem label="Client contact">{project.client.contactPerson} · {project.client.email}</DetailItem>
            <div className="sm:col-span-2"><DetailItem label="Scope"><span className="whitespace-pre-wrap">{project.scope}</span></DetailItem></div>
            <div className="sm:col-span-2"><DetailItem label="Description"><span className="whitespace-pre-wrap">{project.description}</span></DetailItem></div>
          </dl>
        </Card>
      )}

      {tab === 'work' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button icon={<Plus className="h-4 w-4" />} variant="secondary" onClick={() => setMilestoneForm({ open: true, milestone: null })}>Add milestone</Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setTaskForm({ open: true, task: null })}>Add task</Button>
          </div>
          {project.milestones.length === 0 && project.tasks.length === 0 && <Card><EmptyState title="No milestones or tasks yet" description="Break the project into milestones and tasks to track progress." /></Card>}
          {project.milestones.map((m) => {
            const tasks = project.tasks.filter((t) => t.milestoneId === m.id);
            return (
              <Card key={m.id} padded={false}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{m.title}</h3>
                      <Badge value={m.status} />
                      {m.isOverdue && <Badge value="OVERDUE" text="Overdue" />}
                    </div>
                    <p className="text-xs text-slate-500">Due {formatDate(m.dueDate)}{m.description ? ` · ${m.description}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-40"><ProgressBar percent={m.progress.percent} /></div>
                    <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setTaskForm({ open: true, task: null, milestoneId: m.id })} aria-label={`Add task to ${m.title}`} />
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setMilestoneForm({ open: true, milestone: m })} aria-label={`Edit ${m.title}`} />
                    {isAdmin && <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeletingMilestone(m)} aria-label={`Delete ${m.title}`} />}
                  </div>
                </div>
                {tasks.length === 0 ? <p className="px-4 py-4 text-sm text-slate-500">No tasks in this milestone yet.</p> : <ul className="divide-y divide-slate-100">{tasks.map((t) => <TaskRow key={t.id} t={t} />)}</ul>}
              </Card>
            );
          })}
          {unassigned.length > 0 && (
            <Card title={`Tasks without a milestone (${unassigned.length})`} padded={false}>
              <ul className="divide-y divide-slate-100">{unassigned.map((t) => <TaskRow key={t.id} t={t} />)}</ul>
            </Card>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-4">
          <Button icon={<Upload className="h-4 w-4" />} onClick={() => setUploadOpen(true)}>Upload document</Button>
          <DocumentList rows={project.documents.map((d) => ({ ...d, project: { id: project.id, title: project.title } }))} onChanged={load} emptyAction={<Button onClick={() => setUploadOpen(true)}>Upload document</Button>} />
        </div>
      )}

      <ProjectForm open={editOpen} project={project} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load(); }} />
      <MilestoneForm open={milestoneForm.open} projectId={project.id} milestone={milestoneForm.milestone} onClose={() => setMilestoneForm({ open: false, milestone: null })} onSaved={() => { setMilestoneForm({ open: false, milestone: null }); load(); }} />
      <TaskForm open={taskForm.open} projectId={project.id} task={taskForm.task} defaultMilestoneId={taskForm.milestoneId} onClose={() => setTaskForm({ open: false, task: null })} onSaved={() => { setTaskForm({ open: false, task: null }); load(); }} />
      <UploadDocument open={uploadOpen} projectId={project.id} onClose={() => setUploadOpen(false)} onUploaded={() => { setUploadOpen(false); load(); }} />
      <ConfirmDialog
        open={deleteOpen}
        title="Delete project?"
        message={<>This permanently deletes <b>{project.title}</b> together with its milestones, tasks and uploaded documents. This cannot be undone.</>}
        confirmLabel="Delete project"
        onConfirm={async () => {
          try {
            await projectsApi.remove(project.id);
            toast.success('Project deleted');
            navigate('/projects', { replace: true });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeleteOpen(false)}
      />
      <ConfirmDialog
        open={!!deletingTask}
        title="Delete task?"
        message={<>Task <b>{deletingTask?.title}</b> will be removed and project progress recalculated.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await tasksApi.remove(deletingTask!.id);
            toast.success('Task deleted');
            load();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeletingTask(null)}
      />
      <ConfirmDialog
        open={!!deletingMilestone}
        title="Delete milestone?"
        message={<>Milestone <b>{deletingMilestone?.title}</b> will be deleted. Its tasks are kept on the project.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await milestonesApi.remove(deletingMilestone!.id);
            toast.success('Milestone deleted');
            load();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeletingMilestone(null)}
      />
    </>
  );
}

