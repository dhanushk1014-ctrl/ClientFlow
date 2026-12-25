import toast from 'react-hot-toast';
import Button from '../Button';
import { SelectField, TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { useClientOptions, useServices } from '../../hooks/useLookups';
import { projectsApi } from '../../services/endpoints';
import type { Project, ProjectDetail } from '../../types';
import { PRIORITIES, PROJECT_STATUSES, options, toDateInput } from '../../utils/format';

interface Props {
  open: boolean;
  project?: Project | ProjectDetail | null;
  defaultClientId?: string;
  onClose: () => void;
  onSaved: (p: Project) => void;
}

export default function ProjectForm({ open, ...rest }: Props) {
  if (!open) return null;
  return <Inner {...rest} />;
}

function Inner({ project, defaultClientId, onClose, onSaved }: Omit<Props, 'open'>) {
  const clients = useClientOptions(false);
  const services = useServices();
  const f = useForm({
    title: project?.title ?? '',
    clientId: project?.clientId ?? defaultClientId ?? '',
    serviceCategoryId: project?.serviceCategoryId ?? '',
    scope: project?.scope ?? '',
    description: project?.description ?? '',
    startDate: toDateInput(project?.startDate),
    deadline: toDateInput(project?.deadline),
    priority: project?.priority ?? 'MEDIUM',
    status: project?.status ?? 'PLANNING',
    budget: project?.budget != null ? String(Number(project.budget)) : '',
  });

  const submit = f.handleSubmit(
    (v) => ({
      title: required(v.title, 'Project title'),
      clientId: v.clientId ? undefined : 'Select a client',
      deadline: v.startDate && v.deadline && v.deadline < v.startDate ? 'Deadline cannot be before the start date' : undefined,
      budget: v.budget && (isNaN(Number(v.budget)) || Number(v.budget) < 0) ? 'Enter a valid amount' : undefined,
    }),
    async (v) => {
      const body = { ...v, serviceCategoryId: v.serviceCategoryId || null, startDate: v.startDate || null, deadline: v.deadline || null, budget: v.budget === '' ? null : Number(v.budget) };
      const saved = project ? await projectsApi.update(project.id, body) : await projectsApi.create(body);
      toast.success(project ? 'Project updated' : 'Project created');
      onSaved(saved);
    }
  );

  // When editing, the current client may be archived and absent from the active list
  const clientOptions = clients.map((c) => ({ value: c.id, label: c.companyName }));
  if (project && !clientOptions.some((o) => o.value === project.clientId)) clientOptions.unshift({ value: project.clientId, label: project.client.companyName });

  return (
    <Modal
      open
      title={project ? 'Edit project' : 'New project'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {project ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <TextField label="Project title" required wrapperClassName="sm:col-span-2" {...f.bind('title')} />
        <SelectField label="Client" required placeholder="Select a client" options={clientOptions} {...f.bind('clientId')} />
        <SelectField label="Service category" placeholder="Select a service" options={services.map((s) => ({ value: s.id, label: s.name }))} {...f.bind('serviceCategoryId')} />
        <TextField label="Start date" type="date" {...f.bind('startDate')} />
        <TextField label="Deadline" type="date" {...f.bind('deadline')} />
        <SelectField label="Priority" options={options(PRIORITIES)} {...f.bind('priority')} />
        <SelectField label="Status" options={options(PROJECT_STATUSES)} {...f.bind('status')} />
        <TextField label="Budget (₹, optional)" type="number" min="0" step="0.01" {...f.bind('budget')} />
        <div className="hidden sm:block" />
        <TextAreaField label="Project scope" wrapperClassName="sm:col-span-2" {...f.bind('scope')} />
        <TextAreaField label="Description" wrapperClassName="sm:col-span-2" {...f.bind('description')} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
