import { Archive, Pencil, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { PageHeader, SearchInput } from '../components/common';
import DataTable, { type Column } from '../components/DataTable';
import { FilterSelect } from '../components/Form';
import { ConfirmDialog } from '../components/Modal';
import ClientForm from '../components/forms/ClientForm';
import { useList } from '../hooks/useList';
import { errorMessage } from '../services/api';
import { clientsApi } from '../services/endpoints';
import type { Client } from '../types';
import { formatDate } from '../utils/format';

export default function ClientsPage() {
  const navigate = useNavigate();
  const list = useList<Client>(clientsApi.list, { q: '', status: '' });
  const [editing, setEditing] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toggle, setToggle] = useState<Client | null>(null);

  const columns: Column<Client>[] = [
    {
      header: 'Company',
      cell: (c) => (
        <div className="min-w-0">
          <Link to={`/clients/${c.id}`} className="link block truncate" onClick={(e) => e.stopPropagation()}>{c.companyName}</Link>
          <p className="truncate text-xs text-slate-500">{c.location || '—'}</p>
        </div>
      ),
    },
    { header: 'Contact', cell: (c) => <div><p>{c.contactPerson}</p><p className="text-xs text-slate-500">{c.email}</p></div> },
    { header: 'Phone', cell: (c) => c.phone || '—', hideOnMobile: true },
    { header: 'Projects', cell: (c) => c._count?.projects ?? 0, hideOnMobile: true },
    { header: 'Status', cell: (c) => <Badge value={c.status} /> },
    { header: 'Created', cell: (c) => formatDate(c.createdAt), hideOnMobile: true },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="sm" onClick={() => { setEditing(c); setFormOpen(true); }} icon={<Pencil className="h-4 w-4" />} aria-label={`Edit ${c.companyName}`} />
          <Button variant="ghost" size="sm" onClick={() => setToggle(c)} icon={c.status === 'ACTIVE' ? <Archive className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />} aria-label={c.status === 'ACTIVE' ? `Archive ${c.companyName}` : `Restore ${c.companyName}`} />
        </div>
      ),
    },
  ];

  const confirmToggle = async () => {
    if (!toggle) return;
    try {
      if (toggle.status === 'ACTIVE') await clientsApi.archive(toggle.id);
      else await clientsApi.restore(toggle.id);
      toast.success(toggle.status === 'ACTIVE' ? 'Client archived' : 'Client restored');
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    }
  };

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle="Companies you work with"
        actions={<Button onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus className="h-4 w-4" />}>Add client</Button>}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput className="sm:w-80" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search company, contact, email, phone…" />
        <FilterSelect value={String(list.filters.status)} onChange={(v) => list.setFilter('status', v)} placeholder="All statuses" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'ARCHIVED', label: 'Archived' }]} />
        {(!!list.filters.q || !!list.filters.status) && <Button variant="ghost" onClick={list.reset}>Clear filters</Button>}
      </div>
      <DataTable
        columns={columns}
        rows={list.data}
        rowKey={(c) => c.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        meta={list.meta}
        onPage={list.setPage}
        onRowClick={(c) => navigate(`/clients/${c.id}`)}
        emptyTitle={list.filters.q || list.filters.status ? 'No clients match your filters' : 'No clients yet'}
        emptyDescription={list.filters.q || list.filters.status ? 'Try a different search or clear the filters.' : 'Add your first client, or convert a confirmed enquiry.'}
      />
      <ClientForm open={formOpen} client={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); list.reload(); }} />
      <ConfirmDialog
        open={!!toggle}
        title={toggle?.status === 'ACTIVE' ? 'Archive client?' : 'Restore client?'}
        message={toggle?.status === 'ACTIVE' ? `${toggle?.companyName} will be hidden from new project selection. Their projects and history are kept and you can restore them at any time.` : `${toggle?.companyName} will become active again.`}
        confirmLabel={toggle?.status === 'ACTIVE' ? 'Archive' : 'Restore'}
        danger={toggle?.status === 'ACTIVE'}
        onConfirm={confirmToggle}
        onClose={() => setToggle(null)}
      />
    </>
  );
}
