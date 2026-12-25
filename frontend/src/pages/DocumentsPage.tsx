import { Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import Button from '../components/Button';
import { PageHeader, SearchInput } from '../components/common';
import DocumentList from '../components/DocumentList';
import { FilterSelect } from '../components/Form';
import UploadDocument from '../components/UploadDocument';
import { useList } from '../hooks/useList';
import { documentsApi, projectsApi } from '../services/endpoints';
import type { DocumentItem } from '../types';

const TYPES = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'txt', 'csv', 'png', 'jpg', 'zip'];

export default function DocumentsPage() {
  const list = useList<DocumentItem>(documentsApi.list, { q: '', projectId: '', type: '' });
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const filtered = Object.values(list.filters).some(Boolean);

  useEffect(() => {
    projectsApi.options().then(setProjects).catch(() => undefined);
  }, []);

  return (
    <>
      <PageHeader title="Documents" subtitle="Files uploaded to your projects" actions={<Button icon={<Upload className="h-4 w-4" />} onClick={() => setUploadOpen(true)}>Upload document</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput className="w-full sm:w-72" value={String(list.filters.q)} onChange={(v) => list.setFilter('q', v)} placeholder="Search file name…" />
        <FilterSelect value={String(list.filters.projectId)} onChange={(v) => list.setFilter('projectId', v)} placeholder="All projects" options={projects.map((p) => ({ value: p.id, label: p.title }))} />
        <FilterSelect value={String(list.filters.type)} onChange={(v) => list.setFilter('type', v)} placeholder="All file types" options={TYPES.map((t) => ({ value: t, label: t.toUpperCase() }))} />
        {filtered && <Button variant="ghost" onClick={list.reset}>Clear filters</Button>}
      </div>
      <DocumentList rows={list.data} loading={list.loading} error={list.error} meta={list.meta} onPage={list.setPage} onChanged={list.reload} showProject emptyAction={<Button onClick={() => setUploadOpen(true)}>Upload document</Button>} />
      <UploadDocument open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => { setUploadOpen(false); list.reload(); }} />
    </>
  );
}
