import { Eye, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { PageHeader, SearchInput } from '../components/common';
import ConvertEnquiry from '../components/ConvertEnquiry';
import DataTable, { type Column } from '../components/DataTable';
import { FilterDate, FilterSelect } from '../components/Form';
import EnquiryForm from '../components/forms/EnquiryForm';
import { ConfirmDialog } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import { useList } from '../hooks/useList';
import { useServices } from '../hooks/useLookups';
import { errorMessage } from '../services/api';
import { enquiriesApi } from '../services/endpoints';
import type { Enquiry } from '../types';
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, formatDate, options } from '../utils/format';

const INITIAL = { q: '', status: '', source: '', serviceCategoryId: '', from: '', to: '' };

export default function EnquiriesPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const services = useServices();
  const list = useList<Enquiry>(enquiriesApi.list, INITIAL);
  const [editing, setEditing] = useState<Enquiry | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Enquiry | null>(null);
  const [converting, setConverting] = useState<Enquiry | null>(null);
  const filtered = Object.values(list.filters).some(Boolean);

  const changeStatus = async (e: Enquiry, status: string) => {
    try {
      await enquiriesApi.update(e.id, { status });
      toast.success(`Status updated to ${status.replace(/_/g, ' ').toLowerCase()}`);
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const columns: Column<Enquiry>[] = [
    {
      header: 'Enquiry',
      cell: (e) => (
        <div className="min-w-0">
          <Link to={`/enquiries/${e.id}`} className="link block max-w-[260px] truncate" onClick={(ev) => ev.stopPropagation()}>{e.title}</Link>
          <p className="truncate text-xs text-slate-500">{e.companyName} · {e.contactPerson}</p>
        </div>
      ),
    },
    { header: 'Service', cell: (e) => e.serviceCategory?.name ?? '—', hideOnMobile: true },
    { header: 'Source', cell: (e) => <Badge value={e.source} className="!bg-slate-100 !text-slate-700 !ring-slate-500/20" />, hideOnMobile: true },
    { header: 'Date', cell: (e) => formatDate(e.enquiryDate), hideOnMobile: true },
    {
      header: 'Status',
      cell: (e) =>
        e.clientId ? (
          <Badge value="CONFIRMED" text="Converted" />
        ) : (
          <select
            value={e.status}
            onChange={(ev) => changeStatus(e, ev.target.value)}
            onClick={(ev) => ev.stopPropagation()}
            aria-label={`Status of ${e.title}`}
            className="rounded-md border border-slate-200 bg-white py-1 pl-2 pr-6 text-xs focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-300"
          >
            {options(ENQUIRY_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ),
    },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (e) => (
        <div className="flex justify-end gap-1" onClick={(ev) => ev.stopPropagation()}>
          {e.status === 'CONFIRMED' && !e.clientId && <Button size="sm" variant="success" icon={<UserPlus className="h-4 w-4" />} onClick={() => setConverting(e)}>Convert</Button>}
          <Button variant="ghost" size="sm" icon={<Eye className="h-4 w-4" />} onClick={() => navigate(`/enquiries/${e.id}`)} aria-label={`View ${e.title}`} />
          <Button variant="ghost" size="sm" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(e); setFormOpen(true); }} aria-label={`Edit ${e.title}`} />
          {isAdmin && !e.clientId && <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(e)} aria-label={`Delete ${e.title}`} />}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Enquiries" subtitle="Incoming business enquiries and their status" actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>New enquiry</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput className="w-full sm:w-72" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search title, company, contact…" />
        <FilterSelect value={String(list.filters.status)} onChange={(v) => list.setFilter('status', v)} placeholder="All statuses" options={options(ENQUIRY_STATUSES)} />
        <FilterSelect value={String(list.filters.source)} onChange={(v) => list.setFilter('source', v)} placeholder="All sources" options={options(ENQUIRY_SOURCES)} />
        <FilterSelect value={String(list.filters.serviceCategoryId)} onChange={(v) => list.setFilter('serviceCategoryId', v)} placeholder="All services" options={services.map((s) => ({ value: s.id, label: s.name }))} />
        <FilterDate label="From" value={String(list.filters.from)} onChange={(v) => list.setFilter('from', v)} />
        <FilterDate label="To" value={String(list.filters.to)} onChange={(v) => list.setFilter('to', v)} />
        {filtered && <Button variant="ghost" onClick={list.reset}>Clear filters</Button>}
      </div>
      <DataTable
        columns={columns}
        rows={list.data}
        rowKey={(e) => e.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        meta={list.meta}
        onPage={list.setPage}
        onRowClick={(e) => navigate(`/enquiries/${e.id}`)}
        emptyTitle={filtered ? 'No enquiries match your filters' : 'No enquiries yet'}
        emptyDescription={filtered ? 'Try changing or clearing the filters.' : 'Record your first enquiry to start the pipeline.'}
      />
      <EnquiryForm open={formOpen} enquiry={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); list.reload(); }} />
      <ConvertEnquiry enquiry={converting} onClose={() => setConverting(null)} onConverted={(c) => { setConverting(null); list.reload(); navigate(`/clients/${c.id}`); }} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete enquiry?"
        message={<>This permanently deletes <b>{deleting?.title}</b> and its follow-ups. This cannot be undone.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await enquiriesApi.remove(deleting!.id);
            toast.success('Enquiry deleted');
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
