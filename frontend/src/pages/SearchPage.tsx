import { useEffect, useRef } from 'react';
import { api } from '../api/client';
import { Empty, LoadGate, PageHeader, Panel } from '../components/ui';
import { label } from '../lib/format';
import { Link, useLocation } from '../lib/router';
import { useLoad } from '../lib/useLoad';

const TARGETS: Record<string, string> = { asset: '/assets', ticket: '/tickets', employee: '/employees', document: '/documents' };

function highlight(text: string, term: string): string {
  const pattern = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  return text.replace(pattern, '<mark>$1</mark>');
}

export function SearchPage() {
  const { query } = useLocation();
  const term = query.get('q') ?? '';
  const results = useLoad(() => api(`/search?q=${encodeURIComponent(term)}`), [term]);
  const summary = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (summary.current) {
      const count = results.data?.results.length ?? 0;
      summary.current.innerHTML = `${count} result${count === 1 ? '' : 's'} for <strong>${term}</strong>`;
    }
  }, [term, results.data]);

  return (
    <>
      <PageHeader title="Search" />
      <p ref={summary} className="muted" />
      <Panel>
        <LoadGate loading={results.loading} error={results.error}>
          {results.data?.results.length ? (
            <ul className="rows">
              {results.data.results.map((hit: any) => (
                <li key={`${hit.type}-${hit.id}`}>
                  <span>
                    <span className="tagline">{label(hit.type)}</span>{' '}
                    <Link to={hit.type === 'document' ? '/documents' : `${TARGETS[hit.type]}/${hit.id}`}>
                      <span dangerouslySetInnerHTML={{ __html: highlight(hit.title, term) }} />
                    </Link>
                  </span>
                  <span className="muted">{hit.subtitle}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing found. Try a tag number, a name or part of a request subject.</Empty>
          )}
        </LoadGate>
      </Panel>
    </>
  );
}
