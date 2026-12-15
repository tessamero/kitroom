import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../auth';
import { Empty, LoadGate, PageHeader, Panel } from '../components/ui';
import { formatDateTime, label } from '../lib/format';
import { withQuery } from '../lib/paths';
import { useLoad } from '../lib/useLoad';

const TYPES = ['asset', 'ticket', 'document', 'user', 'department', 'template'];
const PAGE = 25;

export function ActivityPage() {
  const { canManage } = useAuth();
  const [entityType, setEntityType] = useState('');
  const [offset, setOffset] = useState(0);
  const activity = useLoad(() => api(withQuery('/activity', { entityType, limit: PAGE, offset })), [entityType, offset]);

  return (
    <>
      <PageHeader title="Activity" subtitle={canManage ? 'Everything recorded for your organisation.' : 'A record of what you have done in Kitroom.'} />
      <div className="filters">
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setOffset(0);
          }}
          aria-label="Record type"
        >
          <option value="">All record types</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {label(type)}
            </option>
          ))}
        </select>
      </div>
      <Panel>
        <LoadGate loading={activity.loading} error={activity.error}>
          {activity.data?.activity.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>What</th>
                    <th>Record</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.data.activity.map((entry: any) => (
                    <tr key={entry.id}>
                      <td>{formatDateTime(entry.created_at)}</td>
                      <td>{entry.actor_name ?? 'System'}</td>
                      <td>{label(entry.action)}</td>
                      <td>
                        {label(entry.entity_type)}
                        {entry.entity_id ? ` #${entry.entity_id}` : ''}
                      </td>
                      <td>{entry.detail ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nothing recorded yet.</Empty>
          )}
        </LoadGate>
        <div className="page-actions">
          <button type="button" className="btn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            Newer
          </button>
          <button type="button" className="btn" disabled={(activity.data?.activity.length ?? 0) < PAGE} onClick={() => setOffset(offset + PAGE)}>
            Older
          </button>
        </div>
      </Panel>
    </>
  );
}
