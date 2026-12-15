import { useState, type FormEvent } from 'react';
import { api, downloadFile, type Row } from '../api/client';
import { useAuth } from '../auth';
import { AssetTag, Dialog, Empty, Field, LoadGate, Notice, PageHeader, Panel, Status } from '../components/ui';
import { formatDate, formatDateTime, formatMoney, label } from '../lib/format';
import { withQuery } from '../lib/paths';
import { Link, navigate, useLocation } from '../lib/router';
import { useLoad } from '../lib/useLoad';

const STATUSES = ['in_stock', 'assigned', 'in_repair', 'retired'];
const CATEGORIES = ['laptop', 'desktop', 'monitor', 'phone', 'tablet', 'peripheral', 'network', 'software'];
const BLANK = { asset_tag: '', name: '', category: 'laptop', serial_number: '', purchase_cost: '', purchased_on: '', warranty_until: '', license_key: '', notes: '' };

function AssetForm(props: { initial: Row; submitLabel: string; withStatus?: boolean; onSubmit(values: Row): Promise<void> }) {
  const [values, setValues] = useState<Row>(props.initial);
  const [error, setError] = useState<string | null>(null);
  const set = (key: string) => (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await props.onSubmit(values);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={submit} className="stack">
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid-2">
        <Field label="Asset tag">
          <input value={values.asset_tag} onChange={set('asset_tag')} required />
        </Field>
        <Field label="Category">
          <select value={values.category} onChange={set('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Name">
        <input value={values.name} onChange={set('name')} required />
      </Field>
      <div className="grid-2">
        <Field label="Serial number">
          <input value={values.serial_number ?? ''} onChange={set('serial_number')} />
        </Field>
        <Field label="Purchase cost (USD)">
          <input type="number" min="0" step="0.01" value={values.purchase_cost ?? ''} onChange={set('purchase_cost')} />
        </Field>
        <Field label="Purchased on">
          <input type="date" value={values.purchased_on ?? ''} onChange={set('purchased_on')} />
        </Field>
        <Field label="Warranty until">
          <input type="date" value={values.warranty_until ?? ''} onChange={set('warranty_until')} />
        </Field>
      </div>
      {props.withStatus && (
        <Field label="Status">
          <select value={values.status} onChange={set('status')}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Licence key" hint="Software only">
        <input value={values.license_key ?? ''} onChange={set('license_key')} />
      </Field>
      <Field label="Notes">
        <textarea rows={3} value={values.notes ?? ''} onChange={set('notes')} />
      </Field>
      <button type="submit" className="btn btn-primary">
        {props.submitLabel}
      </button>
    </form>
  );
}

function ImportDialog(props: { onClose(): void; onDone(): void }) {
  const [format, setFormat] = useState('csv');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await api('/assets/import', { body: { format, content } });
      props.onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog title="Import equipment" onClose={props.onClose}>
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Format">
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="csv">CSV with a header row</option>
            <option value="json">JSON list</option>
          </select>
        </Field>
        <Field label="File contents" hint="Columns: asset_tag, name, category, serial_number, purchase_cost, purchased_on">
          <textarea rows={8} value={content} onChange={(e) => setContent(e.target.value)} required />
        </Field>
        <input
          type="file"
          accept=".csv,.json,.txt"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) setContent(await file.text());
          }}
        />
        <button type="submit" className="btn btn-primary">
          Import
        </button>
      </form>
    </Dialog>
  );
}

export function AssetsPage() {
  const { canManage, organization } = useAuth();
  const { query } = useLocation();
  const filters = {
    status: query.get('status') ?? '',
    category: query.get('category') ?? '',
    q: query.get('q') ?? '',
    sort: query.get('sort') ?? 'asset_tag',
    dir: query.get('dir') ?? 'asc',
  };
  const [dialog, setDialog] = useState<'new' | 'import' | null>(null);
  const assets = useLoad(() => api(withQuery('/assets', { ...filters, limit: 100 })), [query.toString()]);
  const update = (changes: Row) => navigate(withQuery('/assets', { ...filters, ...changes }));

  const sortHeader = (column: string, text: string) => (
    <th>
      <button type="button" className="sort" onClick={() => update({ sort: column, dir: filters.sort === column && filters.dir === 'asc' ? 'desc' : 'asc' })}>
        {text}
        {filters.sort === column ? (filters.dir === 'asc' ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  );

  return (
    <>
      <PageHeader
        title="Equipment"
        subtitle={assets.data ? `${assets.data.total} items match` : undefined}
        actions={
          canManage && (
            <>
              <button type="button" className="btn" onClick={() => void downloadFile(`/exports/assets.csv?org=${organization!.slug}`, 'equipment.csv')}>
                Export CSV
              </button>
              <button type="button" className="btn" onClick={() => setDialog('import')}>
                Import
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setDialog('new')}>
                Add equipment
              </button>
            </>
          )
        }
      />
      <div className="filters">
        <input type="search" placeholder="Filter by name, tag or serial" defaultValue={filters.q} onKeyDown={(e) => e.key === 'Enter' && update({ q: e.currentTarget.value })} aria-label="Filter equipment" />
        <select value={filters.status} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
        <select value={filters.category} onChange={(e) => update({ category: e.target.value })} aria-label="Category">
          <option value="">Any category</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {label(c)}
            </option>
          ))}
        </select>
      </div>
      <Panel>
        <LoadGate loading={assets.loading} error={assets.error}>
          {assets.data?.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {sortHeader('asset_tag', 'Tag')}
                    {sortHeader('name', 'Name')}
                    {sortHeader('category', 'Category')}
                    {sortHeader('status', 'Status')}
                    <th>Issued to</th>
                    {sortHeader('warranty_until', 'Warranty until')}
                  </tr>
                </thead>
                <tbody>
                  {assets.data.items.map((asset: any) => (
                    <tr key={asset.id}>
                      <td>
                        <AssetTag tag={asset.asset_tag} />
                      </td>
                      <td>
                        <Link to={`/assets/${asset.id}`}>{asset.name}</Link>
                      </td>
                      <td>{label(asset.category)}</td>
                      <td>
                        <Status value={asset.status} />
                      </td>
                      <td>{asset.assignee_name ?? ''}</td>
                      <td>{formatDate(asset.warranty_until)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No equipment matches these filters.</Empty>
          )}
        </LoadGate>
      </Panel>
      {dialog === 'new' && (
        <Dialog title="Add equipment" onClose={() => setDialog(null)}>
          <AssetForm
            initial={BLANK}
            submitLabel="Add to inventory"
            onSubmit={async (values) => {
              const result = await api('/assets', { body: values });
              navigate(`/assets/${result.asset.id}`);
            }}
          />
        </Dialog>
      )}
      {dialog === 'import' && (
        <ImportDialog
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            assets.reload();
          }}
        />
      )}
    </>
  );
}

export function AssetDetailPage({ id }: { id: string }) {
  const { canManage } = useAuth();
  const detail = useLoad(() => api(`/assets/${id}`), [id]);
  const people = useLoad(() => api('/users?status=active'), []);
  const [editing, setEditing] = useState(false);
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const asset = detail.data?.asset;

  async function act(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      setNote('');
      detail.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${asset.asset_tag} from the inventory? This cannot be undone.`)) return;
    await api(`/assets/${id}`, { method: 'DELETE' });
    navigate('/assets');
  }

  return (
    <LoadGate loading={detail.loading && !asset} error={detail.error}>
      {asset && (
        <>
          <PageHeader
            title={asset.name}
            subtitle={`${label(asset.category)}${asset.serial_number ? `, serial ${asset.serial_number}` : ''}`}
            actions={
              canManage && (
                <>
                  <button type="button" className="btn" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => void remove()}>
                    Remove
                  </button>
                </>
              )
            }
          />
          {error && <Notice kind="error">{error}</Notice>}
          <div className="grid-2 gap-lg">
            <Panel title="Record">
              <dl className="facts">
                <dt>Asset tag</dt>
                <dd>
                  <AssetTag tag={asset.asset_tag} />
                </dd>
                <dt>Status</dt>
                <dd>
                  <Status value={asset.status} />
                </dd>
                <dt>Issued to</dt>
                <dd>{asset.assigned_to ? <Link to={`/employees/${asset.assigned_to}`}>{asset.assignee_name}</Link> : 'Nobody'}</dd>
                <dt>Purchased</dt>
                <dd>
                  {formatDate(asset.purchased_on)} {asset.purchase_cost != null && `for ${formatMoney(asset.purchase_cost)}`}
                </dd>
                <dt>Warranty until</dt>
                <dd>{formatDate(asset.warranty_until) || 'Not recorded'}</dd>
                {asset.license_key && (
                  <>
                    <dt>Licence key</dt>
                    <dd>
                      <code>{asset.license_key}</code>
                    </dd>
                  </>
                )}
                <dt>Notes</dt>
                <dd>{asset.notes || 'None'}</dd>
              </dl>
            </Panel>

            <div className="stack">
              {canManage && (
                <Panel title={asset.status === 'assigned' ? 'Return or reissue' : 'Issue to an employee'}>
                  <div className="stack">
                    <Field label="Employee">
                      <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                        <option value="">Choose an employee</option>
                        {people.data?.users.map((person: any) => (
                          <option key={person.id} value={person.id}>
                            {person.full_name} ({person.department_name ?? 'No department'})
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Condition note">
                      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Charger included, light wear on lid" />
                    </Field>
                    <div className="page-actions">
                      <button type="button" className="btn btn-primary" disabled={!assignee} onClick={() => void act(() => api(`/assets/${id}/assign`, { body: { userId: Number(assignee), note } }))}>
                        Issue
                      </button>
                      {asset.status === 'assigned' && (
                        <button type="button" className="btn" onClick={() => void act(() => api(`/assets/${id}/return`, { body: { note } }))}>
                          Mark as returned
                        </button>
                      )}
                    </div>
                  </div>
                </Panel>
              )}
              <Panel title="Assignment history">
                {detail.data.history.length ? (
                  <ul className="rows">
                    {detail.data.history.map((entry: any) => (
                      <li key={entry.id}>
                        <span>
                          {entry.user_name}
                          <small className="muted block">
                            Issued by {entry.assigned_by_name}
                            {entry.condition_note ? `. ${entry.condition_note}` : ''}
                          </small>
                        </span>
                        <span className="muted">
                          {formatDateTime(entry.assigned_at)}
                          {entry.returned_at ? ` to ${formatDateTime(entry.returned_at)}` : ' to now'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>This item has never been issued.</Empty>
                )}
              </Panel>
            </div>
          </div>
          {editing && (
            <Dialog title={`Edit ${asset.asset_tag}`} onClose={() => setEditing(false)}>
              <AssetForm
                initial={asset}
                withStatus
                submitLabel="Save changes"
                onSubmit={async (values) => {
                  await api(`/assets/${id}`, { method: 'PUT', body: values });
                  setEditing(false);
                  detail.reload();
                }}
              />
            </Dialog>
          )}
        </>
      )}
    </LoadGate>
  );
}
