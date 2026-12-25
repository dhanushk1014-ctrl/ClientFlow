import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { PageHeader, SearchInput, Tabs } from '../components/common';
import CompleteFollowUp from '../components/CompleteFollowUp';
import DataTable, { type Column } from '../components/DataTable';
import FollowUpForm from '../components/forms/FollowUpForm';
import { ConfirmDialog } from '../components/Modal';
import { useList } from '../hooks/useList';
import { errorMessage } from '../services/api';
import { followUpsApi } from '../services/endpoints';
import type { FollowUp } from '../types';
import { formatDateTime, label } from '../utils/format';

type View = 'overdue' | 'upcoming' | 'completed' | 'all';
const VIEW_FILTERS: Record<View, Record<string, string>> = {
  overdue: { view: 'overdue', status: '' },
  upcoming: { view: 'upcoming', status: '' },
  completed: { view: '', status: 'COMPLETED' },
  all: { view: '', status: '' },
};

export default function FollowUpsPage() {
  const [view, setView] = useState<View>('upcoming');
  const list = useList<FollowUp>(followUpsApi.list, { q: '', ...VIEW_FILTERS.upcoming });
  const [editing, setEditing] = useState<FollowUp | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [deleting, setDeleting] = useState<FollowUp | null>(null);

  const changeView = (v: View) => {
    setView(v);
    list.setFilter('view', VIEW_FILTERS[v].view);
    list.setFilter('status', VIEW_FILTERS[v].status);
  };

  const columns: Column<FollowUp>[] = [
    { header: 'Date & time', cell: (f) => <span className={view === 'overdue' ? 'font-medium text-red-600' : ''}>{formatDateTime(f.followUpDate)}</span> },
    {
      header: 'Regarding',
      cell: (f) =>
        f.client ? <Link to={`/clients/${f.client.id}`} className="link">{f.client.companyName}</Link> : f.enquiry ? <Link to={`/enquiries/${f.enquiry.id}`} className="link">{f.enquiry.title}</Link> : '—',
    },
    { header: 'Method', cell: (f) => label(f.method), hideOnMobile: true },
    { header: 'Notes', cell: (f) => <p className="max-w-xs truncate" title={f.notes}>{f.notes}</p> },
    { header: 'Next action', cell: (f) => f.nextAction || '—', hideOnMobile: true },
    { header: 'Status', cell: (f) => <Badge value={f.status} /> },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (f) => (
        <div className="flex justify-end gap-1">
          {f.status === 'PENDING' && <Button size="sm" variant="success" icon={<Check className="h-4 w-4" />} onClick={() => setCompleting(f)}>Done</Button>}
          <Button variant="ghost" size="sm" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(f); setFormOpen(true); }} aria-label="Edit follow-up" />
          <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(f)} aria-label="Delete follow-up" />
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Follow-ups" subtitle="Client communication and scheduled next steps" actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>Add follow-up</Button>} />
      <Tabs<View>
        active={view}
        onChange={changeView}
        tabs={[
          { id: 'overdue', label: 'Overdue' },
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'completed', label: 'Completed' },
          { id: 'all', label: 'All' },
        ]}
      />
      <div className="mb-4">
        <SearchInput className="sm:w-80" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search notes, client, enquiry…" />
      </div>
      <DataTable
        columns={columns}
        rows={list.data}
        rowKey={(f) => f.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        meta={list.meta}
        onPage={list.setPage}
        emptyTitle={view === 'overdue' ? 'Nothing overdue' : 'No follow-ups found'}
        emptyDescription={view === 'overdue' ? 'All pending follow-ups are on schedule.' : 'Add a follow-up to keep track of client conversations.'}
      />
      <FollowUpForm open={formOpen} followUp={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); list.reload(); }} />
      <CompleteFollowUp followUp={completing} onClose={() => setCompleting(null)} onDone={() => { setCompleting(null); list.reload(); }} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete follow-up?"
        message="This follow-up record will be permanently removed from the discussion history."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await followUpsApi.remove(deleting!.id);
            toast.success('Follow-up deleted');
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
