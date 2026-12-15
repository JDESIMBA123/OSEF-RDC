import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { AdminUserPublic } from '../types/osef';

interface AdminAuthContextValue {
  token: string | null;
  user: AdminUserPublic | null;
  isAuthenticated: boolean;
  sessionChecking: boolean;
  setSession: (token: string, user: AdminUserPublic) => void;
  logout: () => void;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AdminAuthContext = createContext<AdminAuthContextValue>({
  token: null,
  user: null,
  isAuthenticated: false,
  sessionChecking: true,
  setSession: () => {},
  logout: () => {},
  adminFetch: async () => new Response(null, { status: 401 }),
});

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  // Persistent login across refreshes/restarts is backed by server DB sessions + HttpOnly cookie.
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AdminUserPublic | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionChecking, setSessionChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/me', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'OSEF-Admin' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { authenticated?: boolean; user?: AdminUserPublic };
      })
      .then((payload) => {
        if (!active) return;
        if (payload?.user) {
          setUser(payload.user);
          setIsAuthenticated(true);
        }
      })
      .catch(() => {
        // Ignore network errors during initial passive session check
      })
      .finally(() => {
        if (active) setSessionChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: AdminUserPublic) => {
    setToken(nextToken);
    setUser(nextUser);
    setIsAuthenticated(true);
    setSessionChecking(false);
  }, []);

  const logout = useCallback(() => {
    const currentToken = token;
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    void fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'OSEF-Admin',
        ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
      },
    }).catch(() => {});
  }, [token]);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('X-Requested-With', 'OSEF-Admin');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers, credentials: 'include' });
      if (res.status === 401) {
        setToken(null);
        setUser(null);
        setIsAuthenticated(false);
      }
      return res;
    },
    [token],
  );

  return (
    <AdminAuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated,
        sessionChecking,
        setSession,
        logout,
        adminFetch,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
