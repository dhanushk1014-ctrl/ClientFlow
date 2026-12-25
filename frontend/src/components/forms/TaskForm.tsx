import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../Button';
import { SelectField, TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { useUsers } from '../../hooks/useLookups';
import { milestonesApi, projectsApi, tasksApi } from '../../services/endpoints';
import type { Milestone, Task } from '../../types';
import { PRIORITIES, TASK_STATUSES, options, toDateInput } from '../../utils/format';

interface Props {
  open: boolean;
  task?: Task | null;
  projectId?: string; // fixed project; otherwise a project selector is shown
  defaultMilestoneId?: string;
  onClose: () => void;
  onSaved: () => void;
}

export default function TaskForm({ open, ...rest }: Props) {
  if (!open) return null;
  return <Inner {...rest} />;
}

function Inner({ task, projectId, defaultMilestoneId, onClose, onSaved }: Omit<Props, 'open'>) {
  const users = useUsers();
  const [projects, setProjects] = useState<{ id: string; title: string; client: { companyName: string } }[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);

  const f = useForm({
    projectId: task?.projectId ?? projectId ?? '',
    milestoneId: task?.milestoneId ?? defaultMilestoneId ?? '',
    title: task?.title ?? '',
    description: task?.description ?? '',
    assignedToId: task?.assignedToId ?? '',
    dueDate: toDateInput(task?.dueDate),
    priority: task?.priority ?? 'MEDIUM',
    status: task?.status ?? 'TODO',
  });
  const selectedProject = f.values.projectId;

  useEffect(() => {
    if (!projectId && !task) projectsApi.options().then(setProjects).catch(() => undefined);
  }, [projectId, task]);

  useEffect(() => {
    if (!selectedProject) {
      setMilestones([]);
      return;
    }
    milestonesApi.list({ projectId: selectedProject }).then(setMilestones).catch(() => setMilestones([]));
  }, [selectedProject]);

  const submit = f.handleSubmit(
    (v) => ({ title: required(v.title, 'Task title'), projectId: v.projectId ? undefined : 'Select a project' }),
    async (v) => {
      const body = {
        title: v.title,
        description: v.description,
        milestoneId: v.milestoneId || null,
        assignedToId: v.assignedToId || null,
        dueDate: v.dueDate || null,
        priority: v.priority,
        status: v.status,
      };
      if (task) await tasksApi.update(task.id, body);
      else await tasksApi.create({ ...body, projectId: v.projectId });
      toast.success(task ? 'Task updated' : 'Task added');
      onSaved();
    }
  );

  return (
    <Modal
      open
      title={task ? 'Edit task' : 'Add task'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {task ? 'Save changes' : 'Add task'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {!projectId && !task && (
          <SelectField
            label="Project"
            required
            wrapperClassName="sm:col-span-2"
            placeholder="Select a project"
            options={projects.map((p) => ({ value: p.id, label: `${p.title} (${p.client.companyName})` }))}
            {...f.bind('projectId')}
            onChange={(e) => {
              f.setValues((v) => ({ ...v, projectId: e.target.value, milestoneId: '' }));
            }}
          />
        )}
        <TextField label="Task title" required wrapperClassName="sm:col-span-2" {...f.bind('title')} />
        <SelectField label="Milestone" placeholder="No milestone" options={milestones.map((m) => ({ value: m.id, label: m.title }))} {...f.bind('milestoneId')} />
        <SelectField label="Assigned employee" placeholder="Unassigned" options={users.map((u) => ({ value: u.id, label: u.name }))} {...f.bind('assignedToId')} />
        <TextField label="Due date" type="date" {...f.bind('dueDate')} />
        <SelectField label="Priority" options={options(PRIORITIES)} {...f.bind('priority')} />
        <SelectField label="Status" options={options(TASK_STATUSES)} {...f.bind('status')} />
        <div className="hidden sm:block" />
        <TextAreaField label="Description" wrapperClassName="sm:col-span-2" {...f.bind('description')} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
