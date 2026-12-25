import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../Button';
import { SelectField, TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { milestonesApi, projectsApi } from '../../services/endpoints';
import type { Milestone } from '../../types';
import { MILESTONE_STATUSES, options, toDateInput } from '../../utils/format';

interface Props {
  open: boolean;
  milestone?: Milestone | null;
  projectId?: string; // fixed project; otherwise a project selector is shown
  onClose: () => void;
  onSaved: () => void;
}

export default function MilestoneForm({ open, ...rest }: Props) {
  if (!open) return null;
  return <Inner {...rest} />;
}

function Inner({ milestone, projectId, onClose, onSaved }: Omit<Props, 'open'>) {
  const [projects, setProjects] = useState<{ id: string; title: string; client: { companyName: string } }[]>([]);
  useEffect(() => {
    if (!projectId) projectsApi.options().then(setProjects).catch(() => undefined);
  }, [projectId]);

  const f = useForm({
    projectId: projectId ?? '',
    title: milestone?.title ?? '',
    description: milestone?.description ?? '',
    dueDate: toDateInput(milestone?.dueDate),
    status: milestone?.status ?? 'PENDING',
  });

  const submit = f.handleSubmit(
    (v) => ({ title: required(v.title, 'Milestone title'), projectId: v.projectId ? undefined : 'Select a project' }),
    async (v) => {
      const body = { title: v.title, description: v.description, dueDate: v.dueDate || null, status: v.status };
      if (milestone) await milestonesApi.update(milestone.id, body);
      else await projectsApi.addMilestone(v.projectId, body);
      toast.success(milestone ? 'Milestone updated' : 'Milestone added');
      onSaved();
    }
  );

  return (
    <Modal
      open
      title={milestone ? 'Edit milestone' : 'Add milestone'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {milestone ? 'Save changes' : 'Add milestone'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {!projectId && !milestone && (
          <SelectField label="Project" required wrapperClassName="sm:col-span-2" placeholder="Select a project" options={projects.map((p) => ({ value: p.id, label: `${p.title} (${p.client.companyName})` }))} {...f.bind('projectId')} />
        )}
        <TextField label="Milestone title" required wrapperClassName="sm:col-span-2" {...f.bind('title')} />
        <TextField label="Due date" type="date" {...f.bind('dueDate')} />
        <SelectField label="Status" options={options(MILESTONE_STATUSES)} {...f.bind('status')} />
        <TextAreaField label="Description" wrapperClassName="sm:col-span-2" {...f.bind('description')} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
