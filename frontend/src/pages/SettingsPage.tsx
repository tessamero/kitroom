import { useEffect, useState, type FormEvent } from 'react';
import { api, type Row } from '../api/client';
import { useAuth } from '../auth';
import { Field, LoadGate, Notice, PageHeader, Panel } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { useLoad } from '../lib/useLoad';

export function SettingsPage() {
  const { user, refresh } = useAuth();
  const [profile, setProfile] = useState<Row>({ full_name: user!.full_name, title: user!.title ?? '', phone: user!.phone ?? '', location: user!.location ?? '' });
  const [passwords, setPasswords] = useState({ next: '', confirm: '' });
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const prefs = useLoad(() => api('/notifications/preferences'), []);
  const sessions = useLoad(() => api(`/users/${user!.id}/sessions`), []);
  const [settings, setSettings] = useState<Row>({ email: {}, digest: 'weekly' });
  const [signature, setSignature] = useState('');
  const [webhook, setWebhook] = useState('');
  const [preview, setPreview] = useState<Row | null>(null);

  useEffect(() => {
    if (prefs.data) {
      setSettings({ email: {}, digest: 'weekly', ...prefs.data.preferences.settings });
      setSignature(prefs.data.preferences.signature_template ?? '');
      setWebhook(prefs.data.preferences.webhook_url ?? '');
    }
  }, [prefs.data]);

  async function attempt(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      setNotice({ kind: 'success', text: success });
    } catch (err) {
      setNotice({ kind: 'error', text: (err as Error).message });
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    await attempt(async () => {
      await api(`/users/${user!.id}`, { method: 'PUT', body: profile });
      await refresh();
    }, 'Your profile was updated.');
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (passwords.next !== passwords.confirm) return setNotice({ kind: 'error', text: 'The passwords do not match.' });
    await attempt(() => api(`/users/${user!.id}/password`, { method: 'PUT', body: { newPassword: passwords.next } }), 'Your password was changed.');
    setPasswords({ next: '', confirm: '' });
  }

  async function savePreferences(event: FormEvent) {
    event.preventDefault();
    await attempt(() => api('/notifications/preferences', { method: 'PUT', body: { settings, signature_template: signature, webhook_url: webhook } }), 'Notification preferences saved.');
  }

  const setEmail = (key: string, value: boolean) => setSettings({ ...settings, email: { ...settings.email, [key]: value } });
  const setField = (key: string) => (event: { target: { value: string } }) => setProfile({ ...profile, [key]: event.target.value });

  return (
    <>
      <PageHeader title="Account settings" subtitle={user!.email} />
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      <div className="grid-2 gap-lg">
        <Panel title="Profile">
          <form onSubmit={saveProfile} className="stack">
            <Field label="Full name">
              <input value={profile.full_name} onChange={setField('full_name')} required />
            </Field>
            <Field label="Job title">
              <input value={profile.title} onChange={setField('title')} />
            </Field>
            <div className="grid-2">
              <Field label="Phone">
                <input value={profile.phone} onChange={setField('phone')} />
              </Field>
              <Field label="Location">
                <input value={profile.location} onChange={setField('location')} />
              </Field>
            </div>
            <button type="submit" className="btn btn-primary">
              Save profile
            </button>
          </form>
        </Panel>

        <Panel title="Password">
          <form onSubmit={savePassword} className="stack">
            <Field label="New password" hint="At least 8 characters">
              <input type="password" value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} autoComplete="new-password" minLength={8} required />
            </Field>
            <Field label="Confirm new password">
              <input type="password" value={passwords.confirm} onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} autoComplete="new-password" required />
            </Field>
            <button type="submit" className="btn btn-primary">
              Change password
            </button>
          </form>
        </Panel>

        <Panel title="Notifications">
          <LoadGate loading={prefs.loading} error={prefs.error}>
            <form onSubmit={savePreferences} className="stack">
              <label className="check">
                <input type="checkbox" checked={Boolean(settings.email?.ticketUpdates)} onChange={(e) => setEmail('ticketUpdates', e.target.checked)} />
                Email me when my requests are updated
              </label>
              <label className="check">
                <input type="checkbox" checked={Boolean(settings.email?.assetReminders)} onChange={(e) => setEmail('assetReminders', e.target.checked)} />
                Email me equipment return reminders
              </label>
              <Field label="Summary email">
                <select value={settings.digest} onChange={(e) => setSettings({ ...settings, digest: e.target.value })}>
                  <option value="off">Off</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </Field>
              <Field label="Signature" hint="You can use placeholders such as ${user.name}">
                <textarea rows={2} value={signature} onChange={(e) => setSignature(e.target.value)} />
              </Field>
              <Field label="Webhook URL" hint="Receives a JSON message for each notification">
                <input type="url" value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder="http://127.0.0.1:9000/hooks/kitroom" />
              </Field>
              <div className="page-actions wrap">
                <button type="submit" className="btn btn-primary">
                  Save preferences
                </button>
                <button type="button" className="btn" onClick={() => void attempt(async () => setPreview((await api('/notifications/preview', { body: { signature_template: signature } })).preview), 'Preview updated.')}>
                  Preview a message
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!webhook}
                  onClick={() =>
                    void attempt(async () => {
                      const result = await api('/notifications/webhook/test', { body: { url: webhook } });
                      if (!result.delivered) throw new Error(`The webhook answered with status ${result.status}`);
                    }, 'Test message delivered.')
                  }
                >
                  Send test
                </button>
              </div>
              {preview && (
                <div className="preview">
                  <strong>{preview.subject}</strong>
                  <p className="prewrap">{preview.body}</p>
                </div>
              )}
            </form>
          </LoadGate>
        </Panel>

        <Panel title="Recent sign-ins">
          <LoadGate loading={sessions.loading} error={sessions.error}>
            <ul className="rows">
              {sessions.data?.sessions.map((session: any) => (
                <li key={session.id}>
                  <span className="clip">{session.user_agent ?? 'Unknown device'}</span>
                  <span className="muted">
                    {formatDateTime(session.created_at)}
                    {session.revoked_at ? ' (signed out)' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </LoadGate>
        </Panel>
      </div>
    </>
  );
}
