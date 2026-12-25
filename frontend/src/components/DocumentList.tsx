import { Download, FileText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import Button from './Button';
import DataTable, { type Column } from './DataTable';
import { ConfirmDialog } from './Modal';
import { useAuth } from '../hooks/useAuth';
import { downloadFile, errorMessage } from '../services/api';
import { documentsApi } from '../services/endpoints';
import type { DocumentItem, PageMeta } from '../types';
import { fileExtension, formatBytes, formatDateTime } from '../utils/format';

interface Props {
  rows: DocumentItem[];
  loading?: boolean;
  error?: string | null;
  meta?: PageMeta | null;
  onPage?: (p: number) => void;
  onChanged: () => void;
  showProject?: boolean;
  emptyAction?: React.ReactNode;
}

/** Documents table with download + delete (admins any, employees their own uploads). */
export default function DocumentList({ rows, loading, error, meta, onPage, onChanged, showProject, emptyAction }: Props) {
  const { user, isAdmin } = useAuth();
  const [deleting, setDeleting] = useState<DocumentItem | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (d: DocumentItem) => {
    setDownloading(d.id);
    try {
      await downloadFile(`/documents/${d.id}/download`, {}, d.originalName);
    } catch (e) {
      toast.error(errorMessage(e, 'Download failed'));
    } finally {
      setDownloading(null);
    }
  };

  const columns: Column<DocumentItem>[] = [
    {
      header: 'Document',
      cell: (d) => (
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-brand-50 p-2 text-brand-600"><FileText className="h-5 w-5" /></div>
          <div className="min-w-0">
            <p className="max-w-[260px] truncate font-medium text-slate-800" title={d.originalName}>{d.originalName}</p>
            {d.category && <p className="text-xs text-slate-500">{d.category}</p>}
          </div>
        </div>
      ),
    },
    ...(showProject ? [{ header: 'Project', cell: (d: DocumentItem) => (d.project ? <Link to={`/projects/${d.project.id}`} className="link">{d.project.title}</Link> : '—'), hideOnMobile: true }] : []),
    { header: 'Type', cell: (d) => fileExtension(d.originalName), hideOnMobile: true },
    { header: 'Size', cell: (d) => formatBytes(d.size), hideOnMobile: true },
    { header: 'Uploaded', cell: (d) => <div><p className="whitespace-nowrap">{formatDateTime(d.createdAt)}</p><p className="text-xs text-slate-500">{d.uploadedBy?.name ?? 'Unknown'}</p></div> },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (d) => {
        const canDelete = isAdmin || d.uploadedById === user?.id;
        return (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="secondary" icon={<Download className="h-4 w-4" />} loading={downloading === d.id} onClick={() => download(d)}>Download</Button>
            {canDelete && <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(d)} aria-label={`Delete ${d.originalName}`} />}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable columns={columns} rows={rows} rowKey={(d) => d.id} loading={loading} error={error} onRetry={onChanged} meta={meta} onPage={onPage} emptyTitle="No documents yet" emptyDescription="Upload contracts, requirements and deliverables to keep them with the project." emptyAction={emptyAction} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete document?"
        message={<>The file <b>{deleting?.originalName}</b> will be permanently deleted.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await documentsApi.remove(deleting!.id);
            toast.success('Document deleted');
            onChanged();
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
