import { useCallback, useEffect, useRef, useState } from 'react';
import { coalesce } from './coalesce.ts';
import { useApi, useSocket } from './connection.tsx';

export type LiveEvent = 'seats' | 'queue' | 'sessions' | 'me';

const GAP_MS = 1_000;
/** After an outage every browser reloads. Spreading that out keeps the server from being flooded. */
const REFRESH_SPREAD_MS = 3_000;

export interface LiveData<T> {
  data?: T;
  /** Set when the last load failed. `data` is then what was loaded before. */
  error?: Error;
  reload: () => void;
}

/**
 * Loads `path` and loads it again whenever one of the events in `on` arrives, the live
 * connection comes back, the page is shown again, or `everySeconds` have passed.
 */
export function useLiveData<T>(
  path: string,
  { on = [], everySeconds }: { on?: readonly LiveEvent[]; everySeconds?: number } = {},
): LiveData<T> {
  const api = useApi();
  const socket = useSocket();
  const [state, setState] = useState<{ path: string; data?: T; error?: Error }>({ path });
  const loader = useRef<{ call: () => void }>(null);
  const events = on.join(' ');

  useEffect(() => {
    let current = true;
    const { call, stop } = coalesce(async () => {
      try {
        const data = await api.get<T>(path);
        if (current) setState({ path, data });
      } catch (error) {
        if (current) setState((old) => ({ path, data: old.path === path ? old.data : undefined, error: error as Error }));
      }
    }, GAP_MS);
    loader.current = { call };
    call();

    let spread: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(spread);
      spread = setTimeout(call, Math.random() * REFRESH_SPREAD_MS);
    };
    const shown = () => {
      if (document.visibilityState === 'visible') call();
    };
    const names = ['ready', ...events.split(' ').filter(Boolean)];
    for (const name of names) socket.on(name, call);
    socket.on('refresh', refresh);
    document.addEventListener('visibilitychange', shown);
    const timer = everySeconds ? setInterval(call, everySeconds * 1_000) : undefined;

    return () => {
      current = false;
      stop();
      clearTimeout(spread);
      clearInterval(timer);
      for (const name of names) socket.off(name, call);
      socket.off('refresh', refresh);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [api, socket, path, events, everySeconds]);

  const reload = useCallback(() => loader.current?.call(), []);
  return { data: state.path === path ? state.data : undefined, error: state.error, reload };
}
