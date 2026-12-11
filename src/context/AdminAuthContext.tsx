import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { AdminUserPublic } from '../types/osef';

interface AdminAuthContextValue {
  token: string | null;
  user: AdminUserPublic | null;
  setSession: (token: string, user: AdminUserPublic) => void;
  logout: () => void;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AdminAuthContext = createContext<AdminAuthContextValue>({
  token: null,
  user: null,
  setSession: () => {},
  logout: () => {},
  adminFetch: async () => new Response(null, { status: 401 }),
});

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AdminUserPublic | null>(null);

  const setSession = useCallback((nextToken: string, nextUser: AdminUserPublic) => {
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      if (res.status === 401) {
        setToken(null);
        setUser(null);
      }
      return res;
    },
    [token],
  );

  return (
    <AdminAuthContext.Provider value={{ token, user, setSession, logout, adminFetch }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
