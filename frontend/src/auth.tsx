import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getToken, setToken, type Row } from './api/client';

interface AuthState {
  user: Row | null;
  organization: Row | null;
  loading: boolean;
  canManage: boolean;
  isAdmin: boolean;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Row | null>(null);
  const [organization, setOrganization] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setOrganization(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api('/auth/me');
      setUser(me.user);
      setOrganization(me.organization);
    } catch {
      setToken(null);
      setUser(null);
      setOrganization(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await api('/auth/login', { body: { email, password } });
      setToken(result.token);
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // The session is cleared locally either way.
    }
    setToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  const value: AuthState = {
    user,
    organization,
    loading,
    canManage: Boolean(user) && user!.role !== 'employee',
    isAdmin: user?.role === 'admin',
    signIn,
    signOut,
    refresh,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
