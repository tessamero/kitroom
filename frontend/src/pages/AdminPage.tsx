import { useState, type FormEvent } from 'react';
import { api, downloadFile, type Row } from '../api/client';
import { useAuth } from '../auth';
import { Dialog, Field, LoadGate, Notice, PageHeader, Panel, Status } from '../components/ui';
import { formatDateTime, label } from '../lib/format';
import { useLoad } from '../lib/useLoad';

export function AdminPage() {
  const { user, organization } = useAuth();
  const overview = useLoad(() => api('/admin/overview'), []);
  const users = useLoad(() => api('/admin/users'), []);
  const departments = useLoad(() => api('/organizations/departments'), []);
  const templates = useLoad(() => api('/admin/templates'), []);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [department, setDepartment] = useState({ name: '', cost_center: '' });
  const [editing, setEditing] = useState<Row | null>(null);
  const [preview, setPreview] = useState<Row | null>(null);

  async function attempt(action: () => Promise<unknown>, success: string, reload?: () => void) {
    try {
      await action();
      setNotice({ kind: 'success', text: success });
      reload?.();
    } catch (err) {
      setNotice({ kind: 'error', text: (err as Error).message });
    }
  }

  async function addDepartment(event: FormEvent) {
    event.preventDefault();
    await attempt(() => api('/organizations/departments', { body: department }), 'Department added.', departments.reload);
    setDepartment({ name: '', cost_center: '' });
  }

  async function resetPassword(person: Row) {
    try {
      const result = await api(`/admin/users/${person.id}/reset-password`, { method: 'POST' });
      setNotice({ kind: 'success', text: `Temporary password for ${person.full_name}: ${result.temporaryPassword}` });
    } catch (err) {
      setNotice({ kind: 'error', text: (err as Error).message });
    }
  }

  const counts = overview.data?.counts;
  return (
    <>
      <PageHeader
        title="Administration"
        subtitle={overview.data ? `${overview.data.organization.name}, ${label(overview.data.organization.plan)} plan. Join code: ${overview.data.organization.join_code}` : undefined}
        actions={
          <button type="button" className="btn" onClick={() => void downloadFile(`/exports/activity.csv?org=${organization!.slug}`, 'activity.csv')}>
            Export activity
          </button>
        }
      />
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      <LoadGate loading={overview.loading} error={overview.error}>
        {counts && (
          <div className="shelf">
            {[
              ['Accounts', counts.users, `${counts.inactiveUsers} deactivated`],
              ['Departments', counts.departments, ''],
              ['Equipment records', counts.assets, ''],
              ['Requests', counts.tickets, ''],
              ['Documents', counts.documents, ''],
            ].map(([name, total, note]) => (
              <div key={name} className="shelf-item">
                <b>{total}</b>
                <span>{name}</span>
                <small>{note}</small>
              </div>
            ))}
          </div>
        )}
      </LoadGate>

      <Panel title="Accounts">
        <LoadGate loading={users.loading} error={users.error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last sign-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {users.data?.users.map((person: any) => (
                  <tr key={person.id}>
                    <td>{person.full_name}</td>
                    <td>{person.email}</td>
                    <td>
                      <select
                        value={person.role}
                        disabled={person.id === user!.id}
                        aria-label={`Role for ${person.full_name}`}
                        onChange={(e) => void attempt(() => api(`/admin/users/${person.id}/role`, { body: { role: e.target.value } }), 'Role updated.', users.reload)}
                      >
                        {['employee', 'manager', 'admin', ...(['employee', 'manager', 'admin'].includes(person.role) ? [] : [person.role])].map((role) => (
                          <option key={role} value={role}>
                            {label(role)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Status value={person.status} />
                    </td>
                    <td>{formatDateTime(person.last_login_at) || 'Never'}</td>
                    <td className="row-actions">
                      <button type="button" className="link" onClick={() => void resetPassword(person)}>
                        Reset password
                      </button>
                      {person.id !== user!.id && (
                        <button
                          type="button"
                          className="link"
                          onClick={() => void attempt(() => api(`/admin/users/${person.id}/${person.status === 'active' ? 'deactivate' : 'reactivate'}`, { method: 'POST' }), 'Account updated.', users.reload)}
                        >
                          {person.status === 'active' ? 'Deactivate' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LoadGate>
      </Panel>

      <div className="grid-2 gap-lg">
        <Panel title="Departments">
          <ul className="rows">
            {departments.data?.departments.map((d: any) => (
              <li key={d.id}>
                <span>
                  {d.name}
                  <small className="muted block">
                    {d.cost_center ?? 'No cost centre'}, {d.member_count} people
                  </small>
                </span>
                <button type="button" className="link" onClick={() => void attempt(() => api(`/organizations/departments/${d.id}`, { method: 'DELETE' }), 'Department removed.', departments.reload)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={addDepartment} className="inline-form">
            <input placeholder="Department name" value={department.name} onChange={(e) => setDepartment({ ...department, name: e.target.value })} required aria-label="Department name" />
            <input placeholder="Cost centre" value={department.cost_center} onChange={(e) => setDepartment({ ...department, cost_center: e.target.value })} aria-label="Cost centre" />
            <button type="submit" className="btn">
              Add
            </button>
          </form>
        </Panel>

        <Panel title="Message templates">
          <ul className="rows">
            {templates.data?.templates.map((template: any) => (
              <li key={template.id}>
                <span>
                  {label(template.template_key)}
                  <small className="muted block">{template.subject}</small>
                </span>
                <button type="button" className="link" onClick={() => { setEditing(template); setPreview(null); }}>
                  Edit
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Latest activity">
        <ul className="rows">
          {overview.data?.recentActivity.map((entry: any) => (
            <li key={entry.id}>
              <span>
                {entry.actor_name ?? 'System'}: {label(entry.action)}
                {entry.detail ? ` (${entry.detail})` : ''}
              </span>
              <span className="muted">{formatDateTime(entry.created_at)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      {editing && (
        <Dialog title={`Template: ${label(editing.template_key)}`} onClose={() => setEditing(null)}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              void attempt(() => api(`/admin/templates/${editing.template_key}`, { method: 'PUT', body: { subject: editing.subject, body: editing.body } }), 'Template saved.', templates.reload).then(() => setEditing(null));
            }}
          >
            <Field label="Subject">
              <input value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} required />
            </Field>
            <Field label="Body" hint="Placeholders: ${user.name}, ${ticket.id}, ${ticket.subject}, ${asset.tag}, ${asset.name}">
              <textarea rows={7} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} required />
            </Field>
            <div className="page-actions">
              <button type="submit" className="btn btn-primary">
                Save template
              </button>
              <button type="button" className="btn" onClick={() => void attempt(async () => setPreview((await api('/admin/templates/preview', { body: { subject: editing.subject, body: editing.body } })).preview), 'Preview updated.')}>
                Preview
              </button>
            </div>
            {preview && (
              <div className="preview">
                <strong>{preview.subject}</strong>
                <p className="prewrap">{preview.body}</p>
              </div>
            )}
          </form>
        </Dialog>
      )}
    </>
  );
}
