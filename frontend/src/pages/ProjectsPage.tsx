import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { PageHeader, ProgressBar, SearchInput } from '../components/common';
import DataTable, { type Column } from '../components/DataTable';
import { FilterDate, FilterSelect } from '../components/Form';
import ProjectForm from '../components/forms/ProjectForm';
import { useList } from '../hooks/useList';
import { useClientOptions, useServices } from '../hooks/useLookups';
import { projectsApi } from '../services/endpoints';
import type { Project } from '../types';
import { PRIORITIES, PROJECT_STATUSES, formatDate, options } from '../utils/format';

const INITIAL = { q: '', clientId: '', serviceCategoryId: '', priority: '', status: '', from: '', to: '', overdue: false };

export default function ProjectsPage() {
  const navigate = useNavigate();
  const clients = useClientOptions(true);
  const services = useServices();
  const list = useList<Project>(projectsApi.list, INITIAL);
  const [formOpen, setFormOpen] = useState(false);
  const filtered = Object.values(list.filters).some(Boolean);

  const columns: Column<Project>[] = [
    {
      header: 'Project',
      cell: (p) => (
        <div className="min-w-0">
          <Link to={`/projects/${p.id}`} className="link block max-w-[260px] truncate" onClick={(e) => e.stopPropagation()}>{p.title}</Link>
          <p className="truncate text-xs text-slate-500">{p.serviceCategory?.name ?? 'No service category'}</p>
        </div>
      ),
    },
    { header: 'Client', cell: (p) => p.client.companyName, hideOnMobile: true },
    { header: 'Priority', cell: (p) => <Badge value={p.priority} /> },
    { header: 'Status', cell: (p) => <Badge value={p.status} /> },
    {
      header: 'Deadline',
      cell: (p) => (
        <div className="whitespace-nowrap">
          {formatDate(p.deadline)} {p.isOverdue && <Badge value="OVERDUE" text="Overdue" className="ml-1" />}
        </div>
      ),
      hideOnMobile: true,
    },
    { header: 'Progress', className: 'min-w-[140px]', cell: (p) => <ProgressBar percent={p.progress.percent} />, hideOnMobile: true },
  ];

  return (
    <>
      <PageHeader title="Projects" subtitle="Track delivery from planning to completion" actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>New project</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput className="w-full sm:w-64" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search projects or clients…" />
        <FilterSelect value={String(list.filters.clientId)} onChange={(v) => list.setFilter('clientId', v)} placeholder="All clients" options={clients.map((c) => ({ value: c.id, label: c.companyName }))} />
        <FilterSelect value={String(list.filters.serviceCategoryId)} onChange={(v) => list.setFilter('serviceCategoryId', v)} placeholder="All services" options={services.map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect value={String(list.filters.priority)} onChange={(v) => list.setFilter('priority', v)} placeholder="All priorities" options={options(PRIORITIES)} />
        <FilterSelect value={String(list.filters.status)} onChange={(v) => list.setFilter('status', v)} placeholder="All statuses" options={options(PROJECT_STATUSES)} />
        <FilterDate label="Deadline from" value={String(list.filters.from)} onChange={(v) => list.setFilter('from', v)} />
        <FilterDate label="to" value={String(list.filters.to)} onChange={(v) => list.setFilter('to', v)} />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={!!list.filters.overdue} onChange={(e) => list.setFilter('overdue', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
          Overdue only
        </label>
        {filtered && <Button variant="ghost" onClick={list.reset}>Clear filters</Button>}
      </div>
      <DataTable
        columns={columns}
        rows={list.data}
        rowKey={(p) => p.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        meta={list.meta}
        onPage={list.setPage}
        onRowClick={(p) => navigate(`/projects/${p.id}`)}
        emptyTitle={filtered ? 'No projects match your filters' : 'No projects yet'}
        emptyDescription={filtered ? 'Try changing or clearing the filters.' : 'Create a project for one of your clients.'}
      />
      <ProjectForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={(p) => { setFormOpen(false); navigate(`/projects/${p.id}`); }} />
    </>
  );
}
