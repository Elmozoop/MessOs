import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, errorMessage, SESSION_ENDED } from '../lib/api';

import type { SessionInfo } from '../types';

interface SessionContextValue {
  session: SessionInfo | null;
  error: string | null;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSession(await api<SessionInfo>('/session'));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  const logout = useCallback(async () => {
    await api('/logout', 'POST');
    await refresh();
  }, [refresh]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    void refresh();
    const ended = () => setSession(current => current && { ...current, user: null });
    window.addEventListener(SESSION_ENDED, ended);
    return () => window.removeEventListener(SESSION_ENDED, ended);
  }, [refresh]);

  return (
    <SessionContext.Provider value={{ session, error, refresh, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within a SessionProvider');
  return context;
}

/** The loaded session. Only for pages rendered after the app has checked the login. */
export function useLoadedSession(): SessionInfo {
  const { session } = useSession();
  if (!session) throw new Error('The session has not loaded yet');
  return session;
}
