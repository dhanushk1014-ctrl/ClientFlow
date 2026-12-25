import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import Button from './Button';
import { SelectField } from './Form';
import Modal from './Modal';
import { documentsApi, projectsApi } from '../services/endpoints';
import { errorMessage } from '../services/api';
import { formatBytes } from '../utils/format';

interface Props {
  open: boolean;
  projectId?: string; // fixed project; otherwise a project selector is shown
  onClose: () => void;
  onUploaded: () => void;
}

const CATEGORIES = ['Contract', 'Proposal', 'Requirements', 'Design', 'Deliverable', 'Invoice', 'Other'];

export default function UploadDocument({ open, ...rest }: Props) {
  if (!open) return null;
  return <Inner {...rest} />;
}

function Inner({ projectId, onClose, onUploaded }: Omit<Props, 'open'>) {
  const [projects, setProjects] = useState<{ id: string; title: string; client: { companyName: string } }[]>([]);
  const [selected, setSelected] = useState(projectId ?? '');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [progress, setProgress] = useState<number | null>(null);
  const [limits, setLimits] = useState<{ allowedExtensions: string[]; maxFileSizeBytes: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    documentsApi.meta().then(setLimits).catch(() => undefined);
    if (!projectId) projectsApi.options().then(setProjects).catch(() => undefined);
  }, [projectId]);

  const pick = (f: File | null) => {
    setError(undefined);
    setFile(null);
    if (!f || !limits) return setFile(f);
    const ext = `.${f.name.split('.').pop()?.toLowerCase()}`;
    if (!limits.allowedExtensions.includes(ext)) return setError(`This file type is not allowed. Allowed: ${limits.allowedExtensions.join(', ')}`);
    if (f.size > limits.maxFileSizeBytes) return setError(`File is too large (max ${formatBytes(limits.maxFileSizeBytes)})`);
    if (f.size === 0) return setError('The selected file is empty');
    setFile(f);
  };

  const upload = async () => {
    if (!selected) return setError('Select a project');
    if (!file) return setError('Choose a file to upload');
    setProgress(0);
    try {
      await projectsApi.uploadDocument(selected, file, category, setProgress);
      toast.success('Document uploaded');
      onUploaded();
    } catch (err) {
      toast.error(errorMessage(err));
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <Modal
      open
      title="Upload document"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={upload} loading={busy} icon={<Upload className="h-4 w-4" />}>
            {busy ? `Uploading ${progress}%` : 'Upload'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!projectId && (
          <SelectField label="Project" required placeholder="Select a project" value={selected} onChange={(e) => setSelected(e.target.value)} options={projects.map((p) => ({ value: p.id, label: `${p.title} (${p.client.companyName})` }))} />
        )}
        <SelectField label="Category" placeholder="No category" value={category} onChange={(e) => setCategory(e.target.value)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700">
            File <span className="text-red-500">*</span>
          </span>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pick(e.dataTransfer.files?.[0] ?? null);
            }}
            className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 px-4 py-8 text-sm text-slate-500 hover:border-brand-400 hover:bg-brand-50/40"
          >
            <Upload className="h-6 w-6 text-slate-400" />
            {file ? (
              <span className="font-medium text-slate-800">
                {file.name} <span className="font-normal text-slate-500">({formatBytes(file.size)})</span>
              </span>
            ) : (
              <span>Click to choose a file or drag it here</span>
            )}
          </button>
          <input ref={input} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          {limits && (
            <p className="mt-1 text-xs text-slate-500">
              Max {formatBytes(limits.maxFileSizeBytes)} · {limits.allowedExtensions.join(' ')}
            </p>
          )}
          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
        {busy && (
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </Modal>
  );
}
