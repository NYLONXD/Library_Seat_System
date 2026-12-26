import { useEffect, useState } from 'react';
import { useApi, useSocket } from './connection.tsx';
import type { Seat, SeatStatus } from './types.ts';

type Change = [id: number, status: SeatStatus];

/** Keeps the same object for every unchanged seat, so only changed ones are drawn again. */
function apply(seats: Seat[], changes: readonly Change[]): Seat[] {
  if (changes.length === 0) return seats;
  const statuses = new Map(changes);
  return seats.map((seat) => {
    const status = statuses.get(seat.id);
    return status && status !== seat.status ? { ...seat, status } : seat;
  });
}

/** All seats on a level, kept up to date by applying each change as it arrives. */
export function useSeats(level: number): Seat[] | undefined {
  const api = useApi();
  const socket = useSocket();
  const [state, setState] = useState<{ level: number; seats: Seat[] }>();

  useEffect(() => {
    let current = true;
    let turn = 0;
    // Changes that arrive during a load may be newer than its answer, so they are applied again on top.
    let duringLoad: Change[] = [];

    async function load() {
      const mine = ++turn;
      duringLoad = [];
      try {
        const seats = await api.get<Seat[]>(`/seats?level=${level}`);
        if (current && mine === turn) setState({ level, seats: apply(seats, duringLoad) });
      } catch {
        // The live connection reports the problem, and its next `ready` loads again.
      }
    }
    const change = (changes: Change[]) => {
      duringLoad.push(...changes);
      setState((old) => (old?.level === level ? { level, seats: apply(old.seats, changes) } : old));
    };

    void load();
    socket.on('ready', load).on('refresh', load).on('seats', change);
    return () => {
      current = false;
      socket.off('ready', load).off('refresh', load).off('seats', change);
    };
  }, [api, socket, level]);

  return state?.level === level ? state.seats : undefined;
}
