import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../Button';
import { SelectField, TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { useClientOptions } from '../../hooks/useLookups';
import { enquiriesApi, followUpsApi } from '../../services/endpoints';
import type { FollowUp } from '../../types';
import { COMM_METHODS, FOLLOWUP_STATUSES, options, toDateTimeInput } from '../../utils/format';

interface Props {
  open: boolean;
  followUp?: FollowUp | null;
  /** Fix the follow-up to a client or enquiry (hides the selector) */
  fixed?: { clientId?: string; enquiryId?: string; label: string };
  onClose: () => void;
  onSaved: () => void;
}

export default function FollowUpForm({ open, ...rest }: Props) {
  if (!open) return null;
  return <Inner {...rest} />;
}

function Inner({ followUp, fixed, onClose, onSaved }: Omit<Props, 'open'>) {
  const clients = useClientOptions(true);
  const [enquiries, setEnquiries] = useState<{ id: string; title: string; companyName: string }[]>([]);
  useEffect(() => {
    if (!fixed) enquiriesApi.options().then(setEnquiries).catch(() => undefined);
  }, [fixed]);

  const f = useForm({
    target: followUp?.enquiryId && !followUp.clientId ? 'enquiry' : 'client',
    clientId: followUp?.clientId ?? fixed?.clientId ?? '',
    enquiryId: followUp?.enquiryId ?? fixed?.enquiryId ?? '',
    followUpDate: toDateTimeInput(followUp?.followUpDate ?? new Date(Date.now() + 86400000).toISOString()),
    method: followUp?.method ?? 'PHONE',
    notes: followUp?.notes ?? '',
    nextAction: followUp?.nextAction ?? '',
    status: followUp?.status ?? 'PENDING',
  });
  const target = f.values.target;

  const submit = f.handleSubmit(
    (v) => ({
      clientId: !fixed && v.target === 'client' && !v.clientId ? 'Select a client' : undefined,
      enquiryId: !fixed && v.target === 'enquiry' && !v.enquiryId ? 'Select an enquiry' : undefined,
      followUpDate: v.followUpDate ? undefined : 'Follow-up date is required',
      notes: required(v.notes, 'Discussion notes'),
    }),
    async (v) => {
      const body = {
        clientId: fixed ? fixed.clientId ?? null : v.target === 'client' ? v.clientId : null,
        enquiryId: fixed ? fixed.enquiryId ?? null : v.target === 'enquiry' ? v.enquiryId : null,
        followUpDate: new Date(v.followUpDate).toISOString(),
        method: v.method,
        notes: v.notes,
        nextAction: v.nextAction,
        status: v.status,
      };
      if (followUp) await followUpsApi.update(followUp.id, body);
      else await followUpsApi.create(body);
      toast.success(followUp ? 'Follow-up updated' : 'Follow-up scheduled');
      onSaved();
    }
  );

  return (
    <Modal
      open
      title={followUp ? 'Edit follow-up' : 'Add follow-up'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {followUp ? 'Save changes' : 'Save follow-up'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {fixed ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 sm:col-span-2">
            Related to: <b className="text-slate-800">{fixed.label}</b>
          </div>
        ) : (
          <>
            <SelectField
              label="Related to"
              options={[
                { value: 'client', label: 'A client' },
                { value: 'enquiry', label: 'An enquiry' },
              ]}
              {...f.bind('target')}
            />
            {target === 'client' ? (
              <SelectField label="Client" required placeholder="Select a client" options={clients.map((c) => ({ value: c.id, label: c.companyName }))} {...f.bind('clientId')} />
            ) : (
              <SelectField label="Enquiry" required placeholder="Select an enquiry" options={enquiries.map((e) => ({ value: e.id, label: `${e.title} (${e.companyName})` }))} {...f.bind('enquiryId')} />
            )}
          </>
        )}
        <TextField label="Follow-up date & time" type="datetime-local" required {...f.bind('followUpDate')} />
        <SelectField label="Communication method" options={options(COMM_METHODS)} {...f.bind('method')} />
        <TextAreaField label="Discussion notes" required rows={4} wrapperClassName="sm:col-span-2" {...f.bind('notes')} />
        <TextField label="Next action" placeholder="e.g. Send revised quote" wrapperClassName="sm:col-span-2" {...f.bind('nextAction')} />
        {followUp && <SelectField label="Status" options={options(FOLLOWUP_STATUSES)} {...f.bind('status')} />}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
