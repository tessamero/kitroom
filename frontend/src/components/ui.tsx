import type { ReactNode } from 'react';
import { label } from '../lib/format';

export function AssetTag({ tag }: { tag: string }) {
  return <span className="asset-tag">{tag}</span>;
}

export function Status({ value }: { value: string }) {
  return <span className={`status status-${value}`}>{label(value)}</span>;
}

export function PageHeader(props: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{props.title}</h1>
        {props.subtitle && <p className="muted">{props.subtitle}</p>}
      </div>
      {props.actions && <div className="page-actions">{props.actions}</div>}
    </header>
  );
}

export function Panel(props: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${props.className ?? ''}`}>
      {(props.title || props.actions) && (
        <div className="panel-head">
          {props.title && <h2>{props.title}</h2>}
          {props.actions}
        </div>
      )}
      {props.children}
    </section>
  );
}

export function Field(props: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      {props.children}
      {props.hint && <small className="muted">{props.hint}</small>}
    </label>
  );
}

export function Notice(props: { kind?: 'error' | 'success' | 'info'; children: ReactNode }) {
  return (
    <div className={`notice notice-${props.kind ?? 'info'}`} role={props.kind === 'error' ? 'alert' : 'status'}>
      {props.children}
    </div>
  );
}

export function LoadGate(props: { loading: boolean; error: string | null; children: ReactNode }) {
  if (props.error) return <Notice kind="error">{props.error}</Notice>;
  if (props.loading) return <p className="muted">Loading…</p>;
  return <>{props.children}</>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Dialog(props: { title: string; onClose(): void; children: ReactNode }) {
  return (
    <div className="dialog-backdrop" onClick={props.onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={props.title} onClick={(event) => event.stopPropagation()}>
        <div className="panel-head">
          <h2>{props.title}</h2>
          <button type="button" className="btn btn-quiet" onClick={props.onClose} aria-label="Close">
            Close
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
