import { createContext, type ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import { type Api, createApi } from './api.ts';

interface Connection {
  api: Api;
  socket: Socket;
}

const ConnectionContext = createContext<Connection | null>(null);

/**
 * Gives the screens below it one API client and one live connection. Without a token they
 * get only public data. Give it `key={token}` so that signing in or out starts afresh.
 */
export function ConnectionProvider({
  token,
  onSignedOut,
  children,
}: {
  token?: string;
  onSignedOut?: () => void;
  children: ReactNode;
}) {
  const [socket] = useState(() => io({ autoConnect: false, auth: { token }, transports: ['websocket'] }));
  const connection = useMemo(() => ({ api: createApi(token, onSignedOut), socket }), [token, onSignedOut, socket]);

  useEffect(() => {
    socket.connect();
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return <ConnectionContext value={connection}>{children}</ConnectionContext>;
}

function useConnection(): Connection {
  const connection = useContext(ConnectionContext);
  if (!connection) throw new Error('This component needs a ConnectionProvider above it');
  return connection;
}

export const useApi = (): Api => useConnection().api;
export const useSocket = (): Socket => useConnection().socket;

/** False while the live connection is down, when what is on screen may be out of date. */
export function useIsLive(): boolean {
  const socket = useSocket();
  return useSyncExternalStore(
    (notify) => {
      socket.on('connect', notify).on('disconnect', notify);
      return () => {
        socket.off('connect', notify).off('disconnect', notify);
      };
    },
    () => socket.connected,
  );
}
