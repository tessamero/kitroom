import { useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { initials } from '../lib/format';
import { Link, navigate, useLocation } from '../lib/router';

const NAV = [
  { to: '/', label: 'Dashboard' },
  { to: '/assets', label: 'Equipment' },
  { to: '/tickets', label: 'Support requests' },
  { to: '/employees', label: 'Employees' },
  { to: '/documents', label: 'Documents' },
  { to: '/reports', label: 'Reports', staff: true },
  { to: '/activity', label: 'Activity' },
  { to: '/admin', label: 'Administration', admin: true },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, organization, canManage, isAdmin, signOut } = useAuth();
  const { path, query } = useLocation();
  const [term, setTerm] = useState(query.get('q') ?? '');
  const [menuOpen, setMenuOpen] = useState(false);

  function search(event: FormEvent) {
    event.preventDefault();
    if (term.trim()) navigate(`/search?q=${encodeURIComponent(term.trim())}`);
  }

  const items = NAV.filter((item) => (!item.staff || canManage) && (!item.admin || isAdmin));

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <strong>Kitroom</strong>
            <small>{organization?.name}</small>
          </div>
          <button type="button" className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}>
            Menu
          </button>
        </div>
        <nav aria-label="Main">
          {items.map((item) => {
            const active = item.to === '/' ? path === '/' : path.startsWith(item.to);
            return (
              <Link key={item.to} to={item.to} className={active ? 'nav-link active' : 'nav-link'}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <Link to="/settings" className="who">
            <span className="avatar">{initials(user?.full_name ?? '')}</span>
            <span>
              {user?.full_name}
              <small>{user?.title || user?.role}</small>
            </span>
          </Link>
          <button type="button" className="btn btn-quiet on-dark" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <form onSubmit={search} role="search">
            <input
              type="search"
              placeholder="Search equipment, requests, people, documents"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              aria-label="Search"
            />
            <button type="submit" className="btn">
              Search
            </button>
          </form>
          <span className="env-flag" title="This application is intentionally vulnerable and for local testing only">
            Local test instance
          </span>
        </div>
        <main>{children}</main>
      </div>
    </div>
  );
}
