import { useMemo } from 'react';
import { Logo } from '../../brand/Logo.tsx';
import { HoursLine } from '../../components/HoursLine.tsx';
import { SeatCalls } from '../../components/SeatCalls.tsx';
import { useIsLive } from '../../lib/connection.tsx';
import { plural } from '../../lib/format.ts';
import { levelStyle } from '../../lib/level.ts';
import type { Seat, SeatsSummary } from '../../lib/types.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import { useSeats } from '../../lib/use-seats.ts';
import { Bookshelf } from './Bookshelf.tsx';

/** A wall screen, read from the sofas: how full this level is, and who is being called. */
export function LevelDisplay({ level }: { level: number }) {
  const seats = useSeats(level);
  const { data: summary } = useLiveData<SeatsSummary>('/seats/summary', { on: ['queue'], everySeconds: 30 });
  const isLive = useIsLive();
  const zones = useMemo(() => Object.entries(Object.groupBy(seats ?? [], (seat) => seat.zone)) as [string, Seat[]][], [seats]);
  const free = (list: Seat[]) => list.filter((seat) => seat.status === 'available').length;

  if (seats?.length === 0) {
    return <p className="p-10 text-3xl font-bold">There is no level {level}. Check the address of this screen.</p>;
  }

  return (
    <main style={levelStyle(level)} className="grid min-h-dvh bg-(--level) text-paper lg:h-dvh lg:grid-cols-[1fr_minmax(24rem,29vw)]">
      <section className="grid grid-rows-[auto_1fr] gap-[3vh] p-[4vmin]">
        <header className="flex flex-wrap items-baseline justify-between gap-x-[4vw] gap-y-2">
          <h1 className="text-[min(13vh,13vw)] leading-none font-extrabold tracking-tight">Level {level}</h1>
          {seats && <p className="text-[min(6vh,7vw)] leading-none font-bold tabular-nums">{plural(free(seats), 'free seat')}</p>}
        </header>
        <ul className="grid gap-[2.2vh]">
          {zones.map(([zone, list]) => (
            <li key={zone} className="grid min-h-16 grid-cols-[1.2em_1fr_2.1em] items-end gap-[1.5vw] text-[min(8.5vh,9vw)] leading-[0.8] font-extrabold">
              <span aria-hidden>{zone}</span>
              <Bookshelf seats={list} />
              <span className="text-right tabular-nums">
                <span className="sr-only">Zone {zone}, free seats: </span>
                {free(list)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <aside className="@container flex flex-col justify-between gap-[2vh] bg-paper p-[4vmin] text-[clamp(0.9rem,2.25vh,2rem)] text-ink">
        <div>
          <Logo className="mb-[3.5vh] text-[4.1cqw]" />
          <SeatCalls
            rows={8}
            hint="Find the end of your roll number, then tap your card beside the sofas or claim the seat in the app."
          />
        </div>
        {summary && (
          <div className="grid gap-1 border-t-4 border-brand pt-4">
            <p className="font-bold">
              {summary.waiting === 0 ? 'Nobody is waiting for a seat' : `${plural(summary.waiting, 'student')} waiting for a seat`}
            </p>
            <p>
              <HoursLine hours={summary.hours} />
            </p>
            {!isLive && <p className="font-semibold text-alert">Not up to date. Reconnecting…</p>}
          </div>
        )}
      </aside>
    </main>
  );
}
