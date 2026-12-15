import { useEffect, useState, type ReactNode } from 'react';
import { parseHash } from './paths';

export interface RouteLocation {
  path: string;
  query: URLSearchParams;
}

export function useLocation(): RouteLocation {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const { path, search } = parseHash(hash);
  return { path, query: new URLSearchParams(search) };
}

export function navigate(to: string): void {
  window.location.hash = to;
}

export function Link(props: { to: string; children: ReactNode; className?: string; title?: string }) {
  return (
    <a href={`#${props.to}`} className={props.className} title={props.title}>
      {props.children}
    </a>
  );
}
