import { useCallback, useEffect, useRef, useState } from 'react';

import { api, errorMessage } from '../lib/api';

interface ApiState<T> {
  data: T | null;
  error: string | null;
  reload: () => Promise<void>;
  setData: (update: (data: T) => T) => void;
}

/** Loads a GET endpoint, refreshing every `pollMs` and whenever the tab is shown again. */
export function useApi<T>(path: string, pollMs?: number): ApiState<T> {
  const [data, setState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Each load or local edit takes a ticket; a slower, older response is then dropped.
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const result = await api<T>(path);
      if (ticket !== latest.current) return;
      setState(result);
      setError(null);
    } catch (e) {
      if (ticket === latest.current) setError(errorMessage(e));
    }
  }, [path]);

  const setData = useCallback((update: (data: T) => T) => {
    latest.current++;
    setState(current => (current === null ? current : update(current)));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    void reload();
    if (!pollMs) return;
    const refresh = () => {
      if (!document.hidden) void reload();
    };
    const timer = setInterval(refresh, pollMs);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload, pollMs]);

  return { data, error, reload, setData };
}
