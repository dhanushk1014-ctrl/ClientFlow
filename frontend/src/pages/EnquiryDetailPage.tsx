import { Check, Pencil, Plus, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import Badge from '../components/Badge';
import Button from '../components/Button';
import CompleteFollowUp from '../components/CompleteFollowUp';
import { Card, DetailItem, EmptyState, ErrorState, PageHeader, PageLoader } from '../components/common';
import ConvertEnquiry from '../components/ConvertEnquiry';
import { FilterSelect } from '../components/Form';
import EnquiryForm from '../components/forms/EnquiryForm';
import FollowUpForm from '../components/forms/FollowUpForm';
import { errorMessage } from '../services/api';
import { enquiriesApi } from '../services/endpoints';
import type { Enquiry, FollowUp } from '../types';
import { ENQUIRY_STATUSES, formatDate, formatDateTime, label, options } from '../utils/format';

export default function EnquiryDetailPage() {
  const { id = '' } = useParams();
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [converting, setConverting] = useState(false);

  const load = useCallback(() => {
    enquiriesApi.get(id).then((e) => { setEnquiry(e); setError(null); }).catch((e) => setError(errorMessage(e, 'Could not load this enquiry')));
  }, [id]);
  useEffect(load, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!enquiry) return <PageLoader />;

  const setStatus = async (status: string) => {
    if (!status) return;
    try {
      await enquiriesApi.update(enquiry.id, { status });
      toast.success('Status updated');
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        back={{ to: '/enquiries', label: 'All enquiries' }}
        title={enquiry.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge value={enquiry.status} /> {enquiry.companyName} · enquired {formatDate(enquiry.enquiryDate)}</span>}
        actions={
          <>
            {!enquiry.clientId && <FilterSelect value="" onChange={setStatus} placeholder="Change status…" options={options(ENQUIRY_STATUSES).filter((o) => o.value !== enquiry.status)} />}
            <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>Edit</Button>
            {enquiry.status === 'CONFIRMED' && !enquiry.clientId && <Button variant="success" icon={<UserPlus className="h-4 w-4" />} onClick={() => setConverting(true)}>Convert to client</Button>}
          </>
        }
      />

      {enquiry.client && (
        <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Converted to client <Link to={`/clients/${enquiry.client.id}`} className="font-semibold underline">{enquiry.client.companyName}</Link> on {formatDate(enquiry.convertedAt)}.
        </div>
      )}

      <Card title="Enquiry details" className="mb-6">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem label="Contact person">{enquiry.contactPerson}</DetailItem>
          <DetailItem label="Email"><a className="link" href={`mailto:${enquiry.email}`}>{enquiry.email}</a></DetailItem>
          <DetailItem label="Phone">{enquiry.phone}</DetailItem>
          <DetailItem label="Requested service">{enquiry.serviceCategory?.name}</DetailItem>
          <DetailItem label="Source">{label(enquiry.source)}</DetailItem>
          <DetailItem label="Enquiry date">{formatDate(enquiry.enquiryDate)}</DetailItem>
          <div className="sm:col-span-2 lg:col-span-3"><DetailItem label="Description & requirements"><span className="whitespace-pre-wrap">{enquiry.description}</span></DetailItem></div>
        </dl>
      </Card>

      <Card title="Follow-up history" actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setFollowUpOpen(true)}>Add follow-up</Button>} padded={false}>
        {!enquiry.followUps?.length ? (
          <EmptyState title="No follow-ups yet" description="Record calls, emails and meetings, and schedule what happens next." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {enquiry.followUps.map((f) => (
              <li key={f.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{formatDateTime(f.followUpDate)} · {label(f.method)}</p>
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

      <EnquiryForm open={editOpen} enquiry={enquiry} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load(); }} />
      <FollowUpForm open={followUpOpen} fixed={{ enquiryId: enquiry.id, clientId: enquiry.clientId ?? undefined, label: `${enquiry.title} (${enquiry.companyName})` }} onClose={() => setFollowUpOpen(false)} onSaved={() => { setFollowUpOpen(false); load(); }} />
      <CompleteFollowUp followUp={completing} onClose={() => setCompleting(null)} onDone={() => { setCompleting(null); load(); }} />
      <ConvertEnquiry enquiry={converting ? enquiry : null} onClose={() => setConverting(false)} onConverted={() => { setConverting(false); load(); }} />
    </>
  );
}
