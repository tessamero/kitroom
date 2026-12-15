import { useState, type FormEvent } from 'react';
import { api, type Row } from '../api/client';
import { useAuth } from '../auth';
import { AssetTag, Dialog, Empty, Field, LoadGate, Notice, PageHeader, Panel, Status } from '../components/ui';
import { formatDateTime, initials, label } from '../lib/format';
import { Link } from '../lib/router';
import { useLoad } from '../lib/useLoad';

export function EmployeesPage() {
  const { canManage, isAdmin } = useAuth();
  const [department, setDepartment] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<Row | null>(null);
  const departments = useLoad(() => api('/organizations/departments'), []);
  const people = useLoad(() => api(`/users${department ? `?departmentId=${department}` : ''}`), [department]);

  return (
    <>
      <PageHeader
        title="Employees"
        subtitle="The directory for your organisation."
        actions={
          canManage && (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              Add employee
            </button>
          )
        }
      />
      {created && (
        <Notice kind="success">
          {created.user.full_name} was added. Temporary password: <code>{created.temporaryPassword}</code>
        </Notice>
      )}
      <div className="filters">
        <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {departments.data?.departments.map((d: any) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.member_count})
            </option>
          ))}
        </select>
      </div>
      <Panel>
        <LoadGate loading={people.loading} error={people.error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Location</th>
                  <th>Role</th>
                  <th>Equipment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {people.data?.users.map((person: any) => (
                  <tr key={person.id}>
                    <td>
                      <span className="person">
                        <span className="avatar small">{initials(person.full_name)}</span>
                        <span>
                          <Link to={`/employees/${person.id}`}>{person.full_name}</Link>
                          <small className="muted block">{person.title}</small>
                        </span>
                      </span>
                    </td>
                    <td>{person.department_name ?? ''}</td>
                    <td>{person.location ?? ''}</td>
                    <td>{label(person.role)}</td>
                    <td>{person.asset_count}</td>
                    <td>
                      <Status value={person.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LoadGate>
      </Panel>
      {creating && (
        <NewEmployeeDialog
          departments={departments.data?.departments ?? []}
          allowAdmin={isAdmin}
          onClose={() => setCreating(false)}
          onCreated={(result) => {
            setCreating(false);
            setCreated(result);
            people.reload();
          }}
        />
      )}
    </>
  );
}

function NewEmployeeDialog(props: { departments: Row[]; allowAdmin: boolean; onClose(): void; onCreated(result: Row): void }) {
  const [form, setForm] = useState<Row>({ fullName: '', email: '', title: '', departmentId: '', role: 'employee', location: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (key: string) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      props.onCreated(await api('/users', { body: { ...form, departmentId: form.departmentId || null } }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog title="Add employee" onClose={props.onClose}>
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Full name">
          <input value={form.fullName} onChange={set('fullName')} required />
        </Field>
        <Field label="Work email">
          <input type="email" value={form.email} onChange={set('email')} required />
        </Field>
        <div className="grid-2">
          <Field label="Job title">
            <input value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Location">
            <input value={form.location} onChange={set('location')} />
          </Field>
          <Field label="Department">
            <select value={form.departmentId} onChange={set('departmentId')}>
              <option value="">None</option>
              {props.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Role">
            <select value={form.role} onChange={set('role')}>
              <option value="employee">Employee</option>
              <option value="manager">Service desk staff</option>
              {props.allowAdmin && <option value="admin">Administrator</option>}
            </select>
          </Field>
        </div>
        <button type="submit" className="btn btn-primary">
          Create account
        </button>
      </form>
    </Dialog>
  );
}

export function EmployeeDetailPage({ id }: { id: string }) {
  const profile = useLoad(() => api(`/users/${id}`), [id]);
  const person = profile.data?.user;
  return (
    <LoadGate loading={profile.loading} error={profile.error}>
      {person && (
        <>
          <PageHeader title={person.full_name} subtitle={person.title ?? label(person.role)} actions={<Status value={person.status} />} />
          <div className="grid-2 gap-lg">
            <Panel title="Contact">
              <dl className="facts">
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${person.email}`}>{person.email}</a>
                </dd>
                <dt>Phone</dt>
                <dd>{person.phone || 'Not recorded'}</dd>
                <dt>Location</dt>
                <dd>{person.location || 'Not recorded'}</dd>
                <dt>Role</dt>
                <dd>{label(person.role)}</dd>
                <dt>Last sign-in</dt>
                <dd>{formatDateTime(person.last_login_at) || 'Never'}</dd>
              </dl>
            </Panel>
            <Panel title="Equipment on issue">
              {profile.data.assets.length ? (
                <ul className="rows">
                  {profile.data.assets.map((asset: any) => (
                    <li key={asset.id}>
                      <Link to={`/assets/${asset.id}`}>{asset.name}</Link>
                      <AssetTag tag={asset.asset_tag} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No equipment is issued to this person.</Empty>
              )}
            </Panel>
          </div>
        </>
      )}
    </LoadGate>
  );
}
