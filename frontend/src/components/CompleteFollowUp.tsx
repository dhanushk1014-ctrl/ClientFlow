import { useState } from 'react';
import toast from 'react-hot-toast';
import Button from './Button';
import { SelectField, TextAreaField, TextField } from './Form';
import Modal from './Modal';
import { useForm } from '../hooks/useForm';
import { followUpsApi } from '../services/endpoints';
import type { FollowUp } from '../types';
import { COMM_METHODS, options, toDateTimeInput } from '../utils/format';

interface Props {
  followUp: FollowUp | null;
  onClose: () => void;
  onDone: () => void;
}

/** Mark a follow-up completed and (optionally) schedule the next one in the same step. */
export default function CompleteFollowUp({ followUp, onClose, onDone }: Props) {
  if (!followUp) return null;
  return <Inner followUp={followUp} onClose={onClose} onDone={onDone} />;
}

function Inner({ followUp, onClose, onDone }: { followUp: FollowUp; onClose: () => void; onDone: () => void }) {
  const [scheduleNext, setScheduleNext] = useState(false);
  const f = useForm({
    outcome: '',
    nextDate: toDateTimeInput(new Date(Date.now() + 3 * 86400000).toISOString()),
    nextMethod: followUp.method as string,
    nextNotes: '',
    nextAction: '',
  });

  const submit = f.handleSubmit(
    (v) => ({ nextNotes: scheduleNext && !v.nextNotes.trim() ? 'Add notes for the next follow-up' : undefined, nextDate: scheduleNext && !v.nextDate ? 'Pick a date' : undefined }),
    async (v) => {
      await followUpsApi.complete(followUp.id, {
        notes: v.outcome || undefined,
        next: scheduleNext ? { followUpDate: new Date(v.nextDate).toISOString(), method: v.nextMethod, notes: v.nextNotes, nextAction: v.nextAction } : undefined,
      });
      toast.success(scheduleNext ? 'Completed — next follow-up scheduled' : 'Follow-up completed');
      onDone();
    }
  );

  return (
    <Modal
      open
      title="Complete follow-up"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button variant="success" onClick={() => submit()} loading={f.submitting}>
            Mark completed
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {followUp.nextAction && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Planned action: <b className="text-slate-800">{followUp.nextAction}</b>
          </p>
        )}
        <TextAreaField label="Outcome (optional)" placeholder="What was discussed or agreed?" {...f.bind('outcome')} />
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
          Schedule the next follow-up
        </label>
        {scheduleNext && (
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2">
            <TextField label="Next date & time" type="datetime-local" required {...f.bind('nextDate')} />
            <SelectField label="Method" options={options(COMM_METHODS)} {...f.bind('nextMethod')} />
            <TextAreaField label="Notes" required wrapperClassName="sm:col-span-2" rows={2} {...f.bind('nextNotes')} />
            <TextField label="Next action" wrapperClassName="sm:col-span-2" {...f.bind('nextAction')} />
          </div>
        )}
      </div>
    </Modal>
  );
}
