import { Archive, Check, Pencil, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import CompleteFollowUp from '../components/CompleteFollowUp';
import { Card, DetailItem, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, Tabs } from '../components/common';
import ClientForm from '../components/forms/ClientForm';
import FollowUpForm from '../components/forms/FollowUpForm';
import ProjectForm from '../components/forms/ProjectForm';
import { ConfirmDialog } from '../components/Modal';
import { errorMessage } from '../services/api';
import { clientsApi } from '../services/endpoints';
import type { ClientDetail, FollowUp } from '../types';
import { formatDate, formatDateTime, label } from '../utils/format';

type Tab = 'projects' | 'enquiries' | 'followups';

export default function ClientDetailPage() {
  const { id = '' } = useParams();
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('projects');
  const [editOpen, setEditOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [confirmToggle, setConfirmToggle] = useState(false);

  const load = useCallback(() => {
    clientsApi.get(id).then((c) => { setClient(c); setError(null); }).catch((e) => setError(errorMessage(e, 'Could not load this client')));
  }, [id]);
  useEffect(load, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!client) return <PageLoader />;
  const archived = client.status === 'ARCHIVED';

  const toggle = async () => {
    try {
      if (archived) await clientsApi.restore(client.id);
      else await clientsApi.archive(client.id);
      toast.success(archived ? 'Client restored' : 'Client archived');
      load();
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    }
  };

  return (
    <>
      <PageHeader
        back={{ to: '/clients', label: 'All clients' }}
        title={client.companyName}
        subtitle={<span className="flex items-center gap-2"><Badge value={client.status} /> Client since {formatDate(client.createdAt)}</span>}
        actions={
          <>
            <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>Edit</Button>
            <Button variant="secondary" icon={archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />} onClick={() => setConfirmToggle(true)}>{archived ? 'Restore' : 'Archive'}</Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setProjectOpen(true)} disabled={archived} title={archived ? 'Restore the client to add projects' : undefined}>New project</Button>
          </>
        }
      />

      <Card title="Client profile" className="mb-6">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem label="Contact person">{client.contactPerson}</DetailItem>
          <DetailItem label="Email"><a className="link" href={`mailto:${client.email}`}>{client.email}</a></DetailItem>
          <DetailItem label="Phone">{client.phone}</DetailItem>
          <DetailItem label="Website">{client.website && <a className="link" target="_blank" rel="noreferrer noopener" href={/^https?:\/\//.test(client.website) ? client.website : `https://${client.website}`}>{client.website}</a>}</DetailItem>
          <DetailItem label="Location">{client.location}</DetailItem>
          <DetailItem label="Address">{client.address}</DetailItem>
          <div className="sm:col-span-2 lg:col-span-3"><DetailItem label="Service requirements"><span className="whitespace-pre-wrap">{client.serviceRequirements}</span></DetailItem></div>
          <div className="sm:col-span-2 lg:col-span-3"><DetailItem label="Notes"><span className="whitespace-pre-wrap">{client.notes}</span></DetailItem></div>
        </dl>
      </Card>

      <Tabs<Tab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'projects', label: 'Projects', count: client.projects.length },
          { id: 'enquiries', label: 'Enquiries', count: client.enquiries.length },
          { id: 'followups', label: 'Follow-ups', count: client.followUps.length },
        ]}
      />

      {tab === 'projects' && (
        <Card padded={false}>
          {client.projects.length === 0 ? (
            <EmptyState title="No projects yet" description="Create the first project for this client." action={!archived && <Button onClick={() => setProjectOpen(true)}>New project</Button>} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {client.projects.map((p) => (
                <li key={p.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_200px_auto] sm:items-center">
                  <div className="min-w-0">
                    <Link to={`/projects/${p.id}`} className="link block truncate">{p.title}</Link>
                    <p className="text-xs text-slate-500">{p.serviceCategory?.name ?? 'No service'} · Deadline {formatDate(p.deadline)}</p>
                  </div>
                  <ProgressBar percent={p.progress.percent} />
                  <div className="flex gap-2"><Badge value={p.priority} /><Badge value={p.status} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'enquiries' && (
        <Card padded={false}>
          {client.enquiries.length === 0 ? (
            <EmptyState title="No enquiries linked to this client" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {client.enquiries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <Link to={`/enquiries/${e.id}`} className="link block truncate">{e.title}</Link>
                    <p className="text-xs text-slate-500">{formatDate(e.enquiryDate)} · {label(e.source)} · {e.serviceCategory?.name ?? 'No service'}</p>
                  </div>
                  <Badge value={e.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'followups' && (
        <Card title="Discussion history" actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setFollowUpOpen(true)}>Add follow-up</Button>} padded={false}>
          {client.followUps.length === 0 ? (
            <EmptyState title="No follow-ups recorded" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {client.followUps.map((f) => (
                <li key={f.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-800">{formatDateTime(f.followUpDate)} · {label(f.method)}{f.enquiry && <span className="font-normal text-slate-500"> · via enquiry “{f.enquiry.title}”</span>}</p>
                    <div className="flex items-center gap-2">
                      <Badge value={f.status} />
                      {f.status === 'PENDING' && <Button size="sm" variant="success" icon={<Check className="h-4 w-4" />} onClick={() => setCompleting(f)}>Complete</Button>}
                    </div>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{f.notes}</p>
                  {f.nextAction && <p className="mt-1 text-xs text-slate-500">Next action: <b>{f.nextAction}</b></p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <ClientForm open={editOpen} client={client} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load(); }} />
      <ProjectForm open={projectOpen} defaultClientId={client.id} onClose={() => setProjectOpen(false)} onSaved={() => { setProjectOpen(false); load(); setTab('projects'); }} />
      <FollowUpForm open={followUpOpen} fixed={{ clientId: client.id, label: client.companyName }} onClose={() => setFollowUpOpen(false)} onSaved={() => { setFollowUpOpen(false); load(); }} />
      <CompleteFollowUp followUp={completing} onClose={() => setCompleting(null)} onDone={() => { setCompleting(null); load(); }} />
      <ConfirmDialog
        open={confirmToggle}
        title={archived ? 'Restore client?' : 'Archive client?'}
        message={archived ? 'The client will become active again.' : 'The client will be hidden from new project selection. Projects and history are kept.'}
        confirmLabel={archived ? 'Restore' : 'Archive'}
        danger={!archived}
        onConfirm={toggle}
        onClose={() => setConfirmToggle(false)}
      />
    </>
  );
}
