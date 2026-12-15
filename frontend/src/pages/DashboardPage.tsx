import { api } from '../api/client';
import { useAuth } from '../auth';
import { AssetTag, Empty, LoadGate, PageHeader, Panel, Status } from '../components/ui';
import { daysUntil, formatDate, formatDateTime, label } from '../lib/format';
import { Link } from '../lib/router';
import { useLoad } from '../lib/useLoad';

export function DashboardPage() {
  const { user } = useAuth();
  const summary = useLoad(() => api('/reports/summary'), []);
  const tickets = useLoad(() => api('/tickets?mine=true&limit=6'), []);
  const mine = useLoad(() => api(`/users/${user!.id}`), [user!.id]);
  const activity = useLoad(() => api('/activity?limit=8'), []);

  const s = summary.data;
  return (
    <>
      <PageHeader title={`Hello, ${String(user!.full_name).split(' ')[0]}`} subtitle="Here is where things stand today." />
      <LoadGate loading={summary.loading} error={summary.error}>
        {s && (
          <div className="shelf">
            <Link to="/assets" className="shelf-item">
              <b>{s.assets.total}</b>
              <span>pieces of equipment</span>
              <small>
                {s.assets.assigned} issued, {s.assets.in_stock} in stock, {s.assets.in_repair} in repair
              </small>
            </Link>
            <Link to="/tickets" className="shelf-item">
              <b>{s.tickets.open}</b>
              <span>open requests</span>
              <small>{s.tickets.urgent ? `${s.tickets.urgent} marked urgent` : 'None marked urgent'}</small>
            </Link>
            <Link to="/employees" className="shelf-item">
              <b>{s.employees}</b>
              <span>active employees</span>
              <small>{s.documents} shared documents</small>
            </Link>
          </div>
        )}
      </LoadGate>

      <div className="grid-2 gap-lg">
        <Panel title="Your requests" actions={<Link to="/tickets?new=1">New request</Link>}>
          <LoadGate loading={tickets.loading} error={tickets.error}>
            {tickets.data?.tickets.length ? (
              <ul className="rows">
                {tickets.data.tickets.map((ticket: any) => (
                  <li key={ticket.id}>
                    <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
                    <Status value={ticket.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>You have no requests in progress.</Empty>
            )}
          </LoadGate>
        </Panel>

        <Panel title="Equipment issued to you">
          <LoadGate loading={mine.loading} error={mine.error}>
            {mine.data?.assets.length ? (
              <ul className="rows">
                {mine.data.assets.map((asset: any) => (
                  <li key={asset.id}>
                    <Link to={`/assets/${asset.id}`}>{asset.name}</Link>
                    <AssetTag tag={asset.asset_tag} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nothing is currently issued to you.</Empty>
            )}
          </LoadGate>
        </Panel>

        <Panel title="Warranties ending within 90 days">
          {s?.warrantyExpiring.length ? (
            <ul className="rows">
              {s.warrantyExpiring.map((asset: any) => {
                const days = daysUntil(asset.warranty_until);
                return (
                  <li key={asset.id}>
                    <span>
                      <AssetTag tag={asset.asset_tag} /> <Link to={`/assets/${asset.id}`}>{asset.name}</Link>
                    </span>
                    <span className={days < 0 ? 'overdue' : 'muted'}>
                      {days < 0 ? `Ended ${formatDate(asset.warranty_until)}` : `${days} days left`}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No warranties are about to end.</Empty>
          )}
        </Panel>

        <Panel title="Recent activity" actions={<Link to="/activity">See all</Link>}>
          <LoadGate loading={activity.loading} error={activity.error}>
            <ul className="rows">
              {activity.data?.activity.map((entry: any) => (
                <li key={entry.id}>
                  <span>
                    {entry.actor_name ?? 'System'}: {label(entry.action)}
                    {entry.detail ? ` (${entry.detail})` : ''}
                  </span>
                  <span className="muted">{formatDateTime(entry.created_at)}</span>
                </li>
              ))}
            </ul>
          </LoadGate>
        </Panel>
      </div>
    </>
  );
}
