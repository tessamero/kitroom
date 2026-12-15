import { useState } from 'react';
import { api, downloadFile, fileUrl, type Row } from '../api/client';
import { Empty, Field, LoadGate, Notice, PageHeader, Panel } from '../components/ui';
import { formatDate, formatMoney, label } from '../lib/format';
import { useLoad } from '../lib/useLoad';

const OPTIONS: Record<string, { groups: string[]; statuses: string[] }> = {
  tickets: { groups: ['status', 'priority', 'category'], statuses: ['open', 'in_progress', 'waiting', 'resolved', 'closed'] },
  assets: { groups: ['status', 'category'], statuses: ['in_stock', 'assigned', 'in_repair', 'retired'] },
};

export function ReportsPage() {
  const saved = useLoad(() => api('/reports/saved'), []);
  const [entity, setEntity] = useState('tickets');
  const [groupBy, setGroupBy] = useState('status');
  const [statuses, setStatuses] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);

  const definition = () => ({ entity, groupBy, filters: { status: statuses, from: from || undefined, to: to || undefined } });
  const largest = result ? Math.max(1, ...result.rows.map((row: any) => row.total)) : 1;

  async function run() {
    setError(null);
    try {
      setResult(await api('/reports/run', { body: definition() }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function save() {
    const name = window.prompt('Name for this report');
    if (!name) return;
    try {
      await api('/reports/saved', { body: { name, definition: definition() } });
      saved.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function changeEntity(next: string) {
    setEntity(next);
    setGroupBy(OPTIONS[next].groups[0]);
    setStatuses([]);
    setResult(null);
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Count equipment and requests by status, category or priority." />
      {error && <Notice kind="error">{error}</Notice>}
      <div className="split">
        <Panel title="Build a report">
          <div className="stack">
            <div className="grid-2">
              <Field label="Report on">
                <select value={entity} onChange={(e) => changeEntity(e.target.value)}>
                  <option value="tickets">Support requests</option>
                  <option value="assets">Equipment</option>
                </select>
              </Field>
              <Field label="Group by">
                <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                  {OPTIONS[entity].groups.map((g) => (
                    <option key={g} value={g}>
                      {label(g)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={entity === 'assets' ? 'Purchased from' : 'Raised from'}>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="To">
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
            <fieldset className="checks">
              <legend>Only these statuses</legend>
              {OPTIONS[entity].statuses.map((s) => (
                <label key={s} className="check">
                  <input type="checkbox" checked={statuses.includes(s)} onChange={() => setStatuses(statuses.includes(s) ? statuses.filter((x) => x !== s) : [...statuses, s])} />
                  {label(s)}
                </label>
              ))}
            </fieldset>
            <div className="page-actions">
              <button type="button" className="btn btn-primary" onClick={() => void run()}>
                Run report
              </button>
              <button type="button" className="btn" onClick={() => void downloadFile('/reports/run?format=csv', 'report.csv', { method: 'POST', body: definition() })}>
                Download CSV
              </button>
              <button type="button" className="btn" onClick={() => void save()}>
                Save
              </button>
            </div>
          </div>
          {result &&
            (result.rows.length ? (
              <table className="report">
                <thead>
                  <tr>
                    <th>{label(result.columns[0])}</th>
                    <th>Count</th>
                    {result.columns.includes('value') && <th>Purchase value</th>}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row: any) => (
                    <tr key={row[result.columns[0]]}>
                      <td>{label(row[result.columns[0]])}</td>
                      <td>
                        <span className="bar" style={{ width: `${(row.total / largest) * 100}%` }} />
                        {row.total}
                      </td>
                      {result.columns.includes('value') && <td>{formatMoney(row.value)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>Nothing matches this report.</Empty>
            ))}
        </Panel>

        <Panel title="Saved reports">
          <LoadGate loading={saved.loading} error={saved.error}>
            {saved.data?.reports.length ? (
              <ul className="rows">
                {saved.data.reports.map((report: any) => (
                  <li key={report.id}>
                    <span>
                      {report.name}
                      <small className="muted block">
                        {report.created_by_name}, {formatDate(report.created_at)}
                      </small>
                    </span>
                    <span className="row-actions">
                      <a href={fileUrl(`/reports/saved/${report.id}/print?title=${encodeURIComponent(report.name)}`)} target="_blank" rel="noreferrer">
                        Print view
                      </a>
                      <button
                        type="button"
                        className="link"
                        onClick={async () => {
                          await api(`/reports/saved/${report.id}`, { method: 'DELETE' });
                          saved.reload();
                        }}
                      >
                        Delete
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No saved reports yet.</Empty>
            )}
          </LoadGate>
        </Panel>
      </div>
    </>
  );
}
