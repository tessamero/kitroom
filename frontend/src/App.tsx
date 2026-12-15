import type { ReactNode } from 'react';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { Notice } from './components/ui';
import { matchPath } from './lib/paths';
import { Link, useLocation } from './lib/router';
import { ActivityPage } from './pages/ActivityPage';
import { AdminPage } from './pages/AdminPage';
import { AssetDetailPage, AssetsPage } from './pages/AssetsPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { EmployeeDetailPage, EmployeesPage } from './pages/EmployeesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { TicketDetailPage, TicketsPage } from './pages/TicketsPage';

interface Route {
  pattern: string;
  render(params: Record<string, string>): ReactNode;
  staff?: boolean;
  admin?: boolean;
}

const PUBLIC_ROUTES: Route[] = [
  { pattern: '/login', render: () => <LoginPage /> },
  { pattern: '/register', render: () => <RegisterPage /> },
  { pattern: '/forgot-password', render: () => <ForgotPasswordPage /> },
];

const APP_ROUTES: Route[] = [
  { pattern: '/', render: () => <DashboardPage /> },
  { pattern: '/assets', render: () => <AssetsPage /> },
  { pattern: '/assets/:id', render: ({ id }) => <AssetDetailPage id={id} /> },
  { pattern: '/tickets', render: () => <TicketsPage /> },
  { pattern: '/tickets/:id', render: ({ id }) => <TicketDetailPage id={id} /> },
  { pattern: '/employees', render: () => <EmployeesPage /> },
  { pattern: '/employees/:id', render: ({ id }) => <EmployeeDetailPage id={id} /> },
  { pattern: '/documents', render: () => <DocumentsPage /> },
  { pattern: '/reports', render: () => <ReportsPage />, staff: true },
  { pattern: '/search', render: () => <SearchPage /> },
  { pattern: '/activity', render: () => <ActivityPage /> },
  { pattern: '/settings', render: () => <SettingsPage /> },
  { pattern: '/admin', render: () => <AdminPage />, admin: true },
];

function resolve(routes: Route[], path: string): { route: Route; params: Record<string, string> } | null {
  for (const route of routes) {
    const params = matchPath(route.pattern, path);
    if (params) return { route, params };
  }
  return null;
}

export function App() {
  const { user, loading, canManage, isAdmin } = useAuth();
  const { path } = useLocation();

  if (loading) return <p className="boot">Loading Kitroom…</p>;

  const open = resolve(PUBLIC_ROUTES, path);
  if (!user) return <>{open ? open.route.render(open.params) : <LoginPage />}</>;

  const match = resolve(APP_ROUTES, open ? '/' : path);
  let content: ReactNode;
  if (!match) {
    content = (
      <Notice kind="error">
        That page does not exist. <Link to="/">Back to the dashboard</Link>
      </Notice>
    );
  } else if ((match.route.staff && !canManage) || (match.route.admin && !isAdmin)) {
    content = <Notice kind="error">You do not have access to this area.</Notice>;
  } else {
    content = match.route.render(match.params);
  }
  return <Layout>{content}</Layout>;
}
