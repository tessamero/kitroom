import { useState, type FormEvent } from 'react';
import { api, downloadFile, fileUrl, readFileAsBase64, type Row } from '../api/client';
import { useAuth } from '../auth';
import { AssetTag, Dialog, Empty, Field, LoadGate, Notice, PageHeader, Panel, Status } from '../components/ui';
import { formatBytes, formatDateTime, label } from '../lib/format';
import { withQuery } from '../lib/paths';
import { Link, navigate, useLocation } from '../lib/router';
import { useLoad } from '../lib/useLoad';

const STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const CATEGORIES = ['general', 'hardware', 'software', 'access', 'network'];

function NewTicketDialog({ onClose }: { onClose(): void }) {
  const { user } = useAuth();
  const mine = useLoad(() => api(`/users/${user!.id}`), []);
  const [form, setForm] = useState<Row>({ subject: '', description: '', category: 'general', priority: 'normal', asset_id: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (key: string) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await api('/tickets', { body: { ...form, asset_id: form.asset_id || null } });
      navigate(`/tickets/${result.ticket.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog title="New support request" onClose={onClose}>
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="What do you need help with?">
          <input value={form.subject} onChange={set('subject')} required minLength={4} maxLength={160} />
        </Field>
        <Field label="Details">
          <textarea rows={5} value={form.description} onChange={set('description')} required />
        </Field>
        <div className="grid-2">
          <Field label="Category">
            <select value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <select value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {label(p)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Related equipment">
          <select value={form.asset_id} onChange={set('asset_id')}>
            <option value="">None</option>
            {mine.data?.assets.map((asset: any) => (
              <option key={asset.id} value={asset.id}>
                {asset.asset_tag} {asset.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn btn-primary">
          Send request
        </button>
      </form>
    </Dialog>
  );
}

export function TicketsPage() {
  const { canManage } = useAuth();
  const { query } = useLocation();
  const filters = { status: query.get('status') ?? '', priority: query.get('priority') ?? '', mine: query.get('mine') ?? '' };
  const [creating, setCreating] = useState(query.get('new') === '1');
  const tickets = useLoad(() => api(withQuery('/tickets', filters)), [query.toString()]);
  const update = (changes: Row) => navigate(withQuery('/tickets', { ...filters, ...changes }));

  return (
    <>
      <PageHeader
        title="Support requests"
        subtitle={canManage ? 'The service desk queue for your organisation.' : 'Requests you have raised or been assigned.'}
        actions={
          <>
            {canManage && (
              <button type="button" className="btn" onClick={() => void downloadFile(withQuery('/tickets/export.csv', { status: filters.status }), 'requests.csv')}>
                Export CSV
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              New request
            </button>
          </>
        }
      />
      <div className="filters">
        <select value={filters.status} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
        <select value={filters.priority} onChange={(e) => update({ priority: e.target.value })} aria-label="Priority">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {label(p)}
            </option>
          ))}
        </select>
        {canManage && (
          <label className="check">
            <input type="checkbox" checked={filters.mine === 'true'} onChange={(e) => update({ mine: e.target.checked ? 'true' : '' })} />
            Only mine
          </label>
        )}
      </div>
      <Panel>
        <LoadGate loading={tickets.loading} error={tickets.error}>
          {tickets.data?.tickets.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Requester</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assigned to</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.data.tickets.map((ticket: any) => (
                    <tr key={ticket.id}>
                      <td>
                        <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
                        {ticket.asset_tag && (
                          <>
                            {' '}
                            <AssetTag tag={ticket.asset_tag} />
                          </>
                        )}
                      </td>
                      <td>{ticket.requester_name}</td>
                      <td>
                        <span className={`priority priority-${ticket.priority}`}>{label(ticket.priority)}</span>
                      </td>
                      <td>
                        <Status value={ticket.status} />
                      </td>
                      <td>{ticket.assignee_name ?? 'Unassigned'}</td>
                      <td>{formatDateTime(ticket.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No requests match these filters.</Empty>
          )}
        </LoadGate>
      </Panel>
      {creating && <NewTicketDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function renderComment(body: string): string {
  return body
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noreferrer">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

export function TicketDetailPage({ id }: { id: string }) {
  const { user, canManage } = useAuth();
  const detail = useLoad(() => api(`/tickets/${id}`), [id]);
  const staff = useLoad(() => (canManage ? api('/users?status=active') : Promise.resolve({ users: [] })), [canManage]);
  const [comment, setComment] = useState('');
  const [internal, setInternal] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ticket = detail.data?.ticket;

  async function act(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      detail.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addComment(event: FormEvent) {
    event.preventDefault();
    await act(() => api(`/tickets/${id}/comments`, { body: { body: comment, internal } }));
    setComment('');
    setInternal(false);
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError('Attachments must be smaller than 5 MB.');
    if (!/\.(png|jpe?g|pdf|txt|log)$/i.test(file.name)) return setError('Attach an image, PDF or text file.');
    await act(async () => api(`/tickets/${id}/attachments`, { body: { filename: file.name, mimeType: file.type, contentBase64: await readFileAsBase64(file) } }));
  }

  return (
    <LoadGate loading={detail.loading && !ticket} error={detail.error}>
      {ticket && (
        <>
          <PageHeader
            title={ticket.subject}
            subtitle={`Request #${ticket.id}, raised by ${ticket.requester_name} on ${formatDateTime(ticket.created_at)}`}
            actions={<Status value={ticket.status} />}
          />
          {error && <Notice kind="error">{error}</Notice>}
          <div className="split">
            <div className="stack">
              <Panel title="Description">
                <p className="prewrap">{ticket.description}</p>
              </Panel>
              <Panel title="Conversation">
                {detail.data.comments.length === 0 && <Empty>No replies yet.</Empty>}
                <ol className="thread">
                  {detail.data.comments.map((entry: any) => (
                    <li key={entry.id} className={entry.internal ? 'comment internal' : 'comment'}>
                      <div className="comment-meta">
                        <strong>{entry.author_name}</strong>
                        {entry.internal ? <span className="tagline">Internal note</span> : null}
                        <span className="muted">
                          {formatDateTime(entry.created_at)}
                          {entry.updated_at ? ' (edited)' : ''}
                        </span>
                        {(entry.author_id === user!.id || canManage) && (
                          <span className="comment-tools">
                            {entry.author_id === user!.id && (
                              <button type="button" className="link" onClick={() => setEditing(entry)}>
                                Edit
                              </button>
                            )}
                            <button type="button" className="link" onClick={() => void act(() => api(`/tickets/${id}/comments/${entry.id}`, { method: 'DELETE' }))}>
                              Delete
                            </button>
                          </span>
                        )}
                      </div>
                      <div className="comment-body" dangerouslySetInnerHTML={{ __html: renderComment(entry.body) }} />
                    </li>
                  ))}
                </ol>
                <form onSubmit={addComment} className="stack">
                  <Field label="Add a reply">
                    <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} required />
                  </Field>
                  <div className="page-actions">
                    {canManage && (
                      <label className="check">
                        <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                        Internal note (staff only)
                      </label>
                    )}
                    <button type="submit" className="btn btn-primary">
                      Post reply
                    </button>
                  </div>
                </form>
              </Panel>
            </div>

            <div className="stack">
              <Panel title="Details">
                <dl className="facts">
                  <dt>Priority</dt>
                  <dd>
                    <span className={`priority priority-${ticket.priority}`}>{label(ticket.priority)}</span>
                  </dd>
                  <dt>Category</dt>
                  <dd>{label(ticket.category)}</dd>
                  <dt>Equipment</dt>
                  <dd>{ticket.asset_id ? <Link to={`/assets/${ticket.asset_id}`}>{ticket.asset_tag}</Link> : 'None'}</dd>
                  <dt>Assigned to</dt>
                  <dd>
                    {canManage ? (
                      <select value={ticket.assignee_id ?? ''} onChange={(e) => void act(() => api(`/tickets/${id}`, { method: 'PUT', body: { assignee_id: e.target.value ? Number(e.target.value) : null } }))}>
                        <option value="">Unassigned</option>
                        {staff.data?.users
                          .filter((person: any) => person.role !== 'employee')
                          .map((person: any) => (
                            <option key={person.id} value={person.id}>
                              {person.full_name}
                            </option>
                          ))}
                      </select>
                    ) : (
                      ticket.assignee_name ?? 'Unassigned'
                    )}
                  </dd>
                </dl>
                {detail.data.transitions.length > 0 && (
                  <div className="page-actions wrap">
                    {detail.data.transitions
                      .filter((next: string) => next !== 'closed' || canManage)
                      .map((next: string) => (
                        <button key={next} type="button" className="btn" onClick={() => void act(() => api(`/tickets/${id}/status`, { body: { status: next } }))}>
                          Mark {label(next).toLowerCase()}
                        </button>
                      ))}
                  </div>
                )}
              </Panel>
              <Panel title="Attachments">
                {detail.data.attachments.length ? (
                  <ul className="rows">
                    {detail.data.attachments.map((file: any) => (
                      <li key={file.id}>
                        <a href={fileUrl(`/tickets/attachments/${file.id}/download`)} target="_blank" rel="noreferrer">
                          {file.file_name}
                        </a>
                        <span className="muted">{formatBytes(file.size_bytes)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>No files attached.</Empty>
                )}
                <input type="file" onChange={(e) => void attach(e.target.files?.[0])} aria-label="Attach a file" />
              </Panel>
            </div>
          </div>
          {editing && (
            <Dialog title="Edit reply" onClose={() => setEditing(null)}>
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void act(() => api(`/tickets/${id}/comments/${editing.id}`, { method: 'PUT', body: { body: editing.body } })).then(() => setEditing(null));
                }}
              >
                <textarea rows={5} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} required />
                <button type="submit" className="btn btn-primary">
                  Save reply
                </button>
              </form>
            </Dialog>
          )}
        </>
      )}
    </LoadGate>
  );
}
