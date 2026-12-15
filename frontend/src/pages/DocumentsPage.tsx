import { useState, type FormEvent } from 'react';
import { api, downloadFile, fileUrl, readFileAsBase64 } from '../api/client';
import { useAuth } from '../auth';
import { Dialog, Empty, Field, LoadGate, Notice, PageHeader, Panel } from '../components/ui';
import { formatBytes, formatDate, label } from '../lib/format';
import { withQuery } from '../lib/paths';
import { useLoad } from '../lib/useLoad';

const CATEGORIES = ['general', 'policy', 'procedure', 'contract', 'invoice'];
const VISIBILITY: Record<string, string> = { org: 'Everyone in the organisation', managers: 'Service desk staff', private: 'Only me' };

export function DocumentsPage() {
  const { user, canManage } = useAuth();
  const [category, setCategory] = useState('');
  const [pattern, setPattern] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const documents = useLoad(() => api(withQuery('/documents', { category, pattern })), [category, pattern]);

  const toggle = (id: number) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  async function remove(id: number) {
    if (!window.confirm('Delete this document?')) return;
    try {
      await api(`/documents/${id}`, { method: 'DELETE' });
      documents.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function archive() {
    const name = window.prompt('Name for the archive', 'documents');
    if (!name) return;
    try {
      await downloadFile('/documents/archive', `${name}.tar.gz`, { method: 'POST', body: { ids: selected, name } });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Policies, procedures and records shared with your organisation."
        actions={
          <>
            {canManage && selected.length > 0 && (
              <button type="button" className="btn" onClick={() => void archive()}>
                Download {selected.length} as archive
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setUploading(true)}>
              Upload document
            </button>
          </>
        }
      />
      {error && <Notice kind="error">{error}</Notice>}
      <div className="filters">
        <input type="search" placeholder="Filter by title or file name" onKeyDown={(e) => e.key === 'Enter' && setPattern(e.currentTarget.value)} aria-label="Filter documents" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {label(c)}
            </option>
          ))}
        </select>
      </div>
      <Panel>
        <LoadGate loading={documents.loading} error={documents.error}>
          {documents.data?.documents.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {canManage && <th aria-label="Select" />}
                    <th>Title</th>
                    <th>Category</th>
                    <th>Shared with</th>
                    <th>Owner</th>
                    <th>Added</th>
                    <th>Size</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {documents.data.documents.map((doc: any) => (
                    <tr key={doc.id}>
                      {canManage && (
                        <td>
                          <input type="checkbox" checked={selected.includes(doc.id)} onChange={() => toggle(doc.id)} aria-label={`Select ${doc.title}`} />
                        </td>
                      )}
                      <td>
                        <a href={fileUrl(`/documents/${doc.id}/download`)}>{doc.title}</a>
                        <small className="muted block">{doc.file_name}</small>
                      </td>
                      <td>{label(doc.category)}</td>
                      <td>{VISIBILITY[doc.visibility] ?? label(doc.visibility)}</td>
                      <td>{doc.owner_name}</td>
                      <td>{formatDate(doc.created_at)}</td>
                      <td>{formatBytes(doc.size_bytes)}</td>
                      <td className="row-actions">
                        <a href={fileUrl(`/documents/file?name=${encodeURIComponent(doc.stored_name)}`)} target="_blank" rel="noreferrer">
                          Open
                        </a>
                        {(doc.owner_id === user!.id || canManage) && (
                          <button type="button" className="link" onClick={() => void remove(doc.id)}>
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No documents found.</Empty>
          )}
        </LoadGate>
      </Panel>
      {uploading && (
        <UploadDialog
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            documents.reload();
          }}
        />
      )}
    </>
  );
}

function UploadDialog(props: { onClose(): void; onDone(): void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('general');
  const [visibility, setVisibility] = useState('org');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setError('Choose a file to upload.');
    try {
      await api('/documents', { body: { title: title || file.name, category, visibility, filename: file.name, contentBase64: await readFileAsBase64(file) } });
      props.onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog title="Upload document" onClose={props.onClose}>
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="File" hint="PDF, Word, Excel, text, CSV, Markdown or image. Up to 10 MB.">
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
        </Field>
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={file?.name ?? ''} />
        </Field>
        <div className="grid-2">
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Shared with">
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              {Object.entries(VISIBILITY).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <button type="submit" className="btn btn-primary">
          Upload
        </button>
      </form>
    </Dialog>
  );
}
