import { useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api/client';
import { useAuth } from '../auth';
import { Field, Notice } from '../components/ui';
import { Link, navigate, useLocation } from '../lib/router';

function AuthFrame(props: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true" />
          <strong>Kitroom</strong>
        </div>
        <h1>{props.title}</h1>
        <p className="muted">{props.lead}</p>
        {props.children}
      </div>
      <p className="auth-warning">
        Kitroom is an intentionally vulnerable sample application for local security testing. Do not enter real credentials or
        deploy it anywhere.
      </p>
    </div>
  );
}

export function LoginPage() {
  const { signIn } = useAuth();
  const { query } = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      const next = query.get('next');
      if (next) {
        window.location.href = next;
      } else {
        navigate('/');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title="Sign in" lead="Equipment, requests and documents for your organisation.">
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Work email">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </Field>
        <Field label="Password">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </Field>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="auth-links">
        <Link to="/forgot-password">Forgot your password?</Link>
        <Link to="/register">Create an account</Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const [form, setForm] = useState({ fullName: '', email: '', organization: '', joinCode: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form.password.length < 10) return setError('Choose a password with at least 10 characters.');
    if (!/[0-9]/.test(form.password) || !/[A-Za-z]/.test(form.password)) return setError('Use both letters and numbers in your password.');
    if (form.password !== form.confirm) return setError('The passwords do not match.');
    setError(null);
    try {
      await api('/auth/register', {
        body: {
          fullName: form.fullName,
          email: form.email,
          organization: form.organization,
          joinCode: form.joinCode,
          password: form.password,
          role: 'employee',
        },
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (done) {
    return (
      <AuthFrame title="Account created" lead="You can now sign in with your new account.">
        <Link to="/login" className="btn btn-primary">
          Go to sign in
        </Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Create an account" lead="Ask your IT team for your organisation name and join code.">
      <form onSubmit={submit} className="stack">
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Full name">
          <input value={form.fullName} onChange={set('fullName')} required />
        </Field>
        <Field label="Work email">
          <input type="email" value={form.email} onChange={set('email')} required />
        </Field>
        <div className="grid-2">
          <Field label="Organisation" hint="For example: harbourline">
            <input value={form.organization} onChange={set('organization')} required />
          </Field>
          <Field label="Join code">
            <input value={form.joinCode} onChange={set('joinCode')} required />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Password">
            <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required />
          </Field>
          <Field label="Confirm password">
            <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required />
          </Field>
        </div>
        <button type="submit" className="btn btn-primary">
          Create account
        </button>
      </form>
      <p className="auth-links">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [stage, setStage] = useState<'request' | 'reset' | 'done'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function request(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const result = await api('/auth/forgot-password', { body: { email } });
      setMessage(result.resetCode ? `${result.message} Local test code: ${result.resetCode}` : result.message);
      setStage('reset');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api('/auth/reset-password', { body: { email, code, newPassword } });
      setStage('done');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <AuthFrame title="Reset your password" lead="We will issue a six digit code for your account.">
      {error && <Notice kind="error">{error}</Notice>}
      {stage === 'request' && (
        <form onSubmit={request} className="stack">
          <Field label="Work email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <button type="submit" className="btn btn-primary">
            Send reset code
          </button>
        </form>
      )}
      {stage === 'reset' && (
        <form onSubmit={reset} className="stack">
          {message && <Notice>{message}</Notice>}
          <Field label="Reset code">
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" required />
          </Field>
          <Field label="New password" hint="At least 8 characters">
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required />
          </Field>
          <button type="submit" className="btn btn-primary">
            Set new password
          </button>
        </form>
      )}
      {stage === 'done' && <Notice kind="success">Your password has been changed. You can sign in now.</Notice>}
      <p className="auth-links">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthFrame>
  );
}
