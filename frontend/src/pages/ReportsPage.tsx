import { FileDown, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../components/Button';
import { Card, EmptyState, ErrorState, PageHeader, SearchInput, Spinner } from '../components/common';
import { FilterDate, FilterSelect } from '../components/Form';
import { useClientOptions, useServices, useUsers } from '../hooks/useLookups';
import { cleanParams, downloadFile, errorMessage } from '../services/api';
import { projectsApi, reportsApi } from '../services/endpoints';
import type { ReportData } from '../types';
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, FOLLOWUP_STATUSES, PRIORITIES, PROJECT_STATUSES, TASK_STATUSES, options } from '../utils/format';

type ReportType = 'clients' | 'enquiries' | 'projects' | 'tasks' | 'followups';
const TYPES: { id: ReportType; label: string; dateLabel: string }[] = [
  { id: 'clients', label: 'Clients', dateLabel: 'Created' },
  { id: 'enquiries', label: 'Enquiries', dateLabel: 'Enquiry date' },
  { id: 'projects', label: 'Projects', dateLabel: 'Deadline' },
  { id: 'tasks', label: 'Tasks', dateLabel: 'Due date' },
  { id: 'followups', label: 'Follow-ups', dateLabel: 'Follow-up date' },
];
const EMPTY = { q: '', status: '', source: '', priority: '', clientId: '', serviceCategoryId: '', projectId: '', assignedToId: '', view: '', from: '', to: '', overdue: false };
const PREVIEW_ROWS = 50;

export default function ReportsPage() {
  const [type, setType] = useState<ReportType>('projects');
  const [filters, setFilters] = useState<Record<string, string | boolean>>(EMPTY);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const clients = useClientOptions(true);
  const services = useServices();
  const users = useUsers();
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    projectsApi.options().then(setProjects).catch(() => undefined);
  }, []);

  const set = (k: string, v: string | boolean) => setFilters((f) => ({ ...f, [k]: v }));
  const changeType = (t: ReportType) => {
    setType(t);
    setFilters(EMPTY);
  };

  const generate = useCallback(() => {
    setLoading(true);
    setError(null);
    reportsApi
      .preview(type, filters)
      .then(setReport)
      .catch((e) => setError(errorMessage(e, 'Could not generate the report')))
      .finally(() => setLoading(false));
  }, [type, filters]);

  // Generate on type change and (debounced) on filter change
  useEffect(() => {
    const t = setTimeout(generate, 400);
    return () => clearTimeout(t);
  }, [generate]);

  const exportAs = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    try {
      await downloadFile(`/reports/${type}`, cleanParams({ ...filters, format }), `clientflow-${type}.${format}`);
      toast.success(`${format.toUpperCase()} downloaded`);
    } catch (e) {
      toast.error(errorMessage(e, 'Export failed'));
    } finally {
      setExporting(null);
    }
  };

  const dateLabel = TYPES.find((t) => t.id === type)!.dateLabel;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Filter your data, preview it, then export as CSV or PDF"
        actions={
          <>
            <Button variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} loading={exporting === 'csv'} disabled={!report?.total} onClick={() => exportAs('csv')}>Export CSV</Button>
            <Button icon={<FileDown className="h-4 w-4" />} loading={exporting === 'pdf'} disabled={!report?.total} onClick={() => exportAs('pdf')}>Download PDF</Button>
          </>
        }
      />

      <div className="mb-4 flex gap-2 overflow-x-auto">
        {TYPES.map((t) => (
          <button key={t.id} onClick={() => changeType(t.id)} className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition ${type === t.id ? 'bg-brand-600 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput className="w-full sm:w-64" value={String(filters.q)} onChange={(v) => set('q', v)} placeholder="Search…" />
          {type === 'clients' && <FilterSelect value={String(filters.status)} onChange={(v) => set('status', v)} placeholder="All statuses" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'ARCHIVED', label: 'Archived' }]} />}
          {type === 'enquiries' && (
            <>
              <FilterSelect value={String(filters.status)} onChange={(v) => set('status', v)} placeholder="All statuses" options={options(ENQUIRY_STATUSES)} />
              <FilterSelect value={String(filters.source)} onChange={(v) => set('source', v)} placeholder="All sources" options={options(ENQUIRY_SOURCES)} />
              <FilterSelect value={String(filters.serviceCategoryId)} onChange={(v) => set('serviceCategoryId', v)} placeholder="All services" options={services.map((s) => ({ value: s.id, label: s.name }))} />
            </>
          )}
          {type === 'projects' && (
            <>
              <FilterSelect value={String(filters.clientId)} onChange={(v) => set('clientId', v)} placeholder="All clients" options={clients.map((c) => ({ value: c.id, label: c.companyName }))} />
              <FilterSelect value={String(filters.serviceCategoryId)} onChange={(v) => set('serviceCategoryId', v)} placeholder="All services" options={services.map((s) => ({ value: s.id, label: s.name }))} />
              <FilterSelect value={String(filters.priority)} onChange={(v) => set('priority', v)} placeholder="All priorities" options={options(PRIORITIES)} />
              <FilterSelect value={String(filters.status)} onChange={(v) => set('status', v)} placeholder="All statuses" options={options(PROJECT_STATUSES)} />
            </>
          )}
          {type === 'tasks' && (
            <>
              <FilterSelect value={String(filters.projectId)} onChange={(v) => set('projectId', v)} placeholder="All projects" options={projects.map((p) => ({ value: p.id, label: p.title }))} />
              <FilterSelect value={String(filters.status)} onChange={(v) => set('status', v)} placeholder="All statuses" options={options(TASK_STATUSES)} />
              <FilterSelect value={String(filters.priority)} onChange={(v) => set('priority', v)} placeholder="All priorities" options={options(PRIORITIES)} />
              <FilterSelect value={String(filters.assignedToId)} onChange={(v) => set('assignedToId', v)} placeholder="Any assignee" options={users.map((u) => ({ value: u.id, label: u.name }))} />
            </>
          )}
          {type === 'followups' && (
            <>
              <FilterSelect value={String(filters.status)} onChange={(v) => set('status', v)} placeholder="All statuses" options={options(FOLLOWUP_STATUSES)} />
              <FilterSelect value={String(filters.view)} onChange={(v) => set('view', v)} placeholder="Any timing" options={[{ value: 'overdue', label: 'Overdue' }, { value: 'upcoming', label: 'Upcoming' }]} />
            </>
          )}
          <FilterDate label={`${dateLabel} from`} value={String(filters.from)} onChange={(v) => set('from', v)} />
          <FilterDate label="to" value={String(filters.to)} onChange={(v) => set('to', v)} />
          {(type === 'projects' || type === 'tasks') && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={!!filters.overdue} onChange={(e) => set('overdue', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Overdue only
            </label>
          )}
          <Button variant="ghost" onClick={() => setFilters(EMPTY)}>Clear</Button>
          <Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={generate}>Refresh</Button>
        </div>
      </Card>

      {error ? (
        <ErrorState message={error} onRetry={generate} />
      ) : (
        <Card title={report ? `${report.title} — ${report.total} record${report.total === 1 ? '' : 's'}` : 'Report'} actions={loading ? <Spinner /> : undefined} padded={false}>
          {!report || (loading && !report.rows.length) ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Spinner /> Generating…</div>
          ) : report.rows.length === 0 ? (
            <EmptyState title="No records match these filters" description="Adjust the filters to see data." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>{report.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.rows.slice(0, PREVIEW_ROWS).map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">{report.columns.map((c) => <td key={c.key} className="max-w-xs truncate px-4 py-2.5 text-slate-700" title={String(r[c.key] ?? '')}>{r[c.key] ?? ''}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {report.total > PREVIEW_ROWS && <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Showing the first {PREVIEW_ROWS} of {report.total} records. CSV and PDF exports include all {report.total}.</p>}
            </>
          )}
        </Card>
      )}
      <p className="mt-3 text-xs text-slate-400">Exports are capped at 5,000 records per report.</p>
    </>
  );
}
