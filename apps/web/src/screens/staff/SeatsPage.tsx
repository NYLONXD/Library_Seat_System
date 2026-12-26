import { useCallback, useMemo, useState } from 'react';
import { Problem } from '../../components/Problem.tsx';
import { levelStyle } from '../../lib/level.ts';
import type { Attention, SeatRef, SeatsSummary } from '../../lib/types.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import { useSeats } from '../../lib/use-seats.ts';
import { AttentionLists } from './AttentionLists.tsx';
import { SeatMap } from './SeatMap.tsx';
import { SeatPanel } from './SeatPanel.tsx';

export function SeatsPage() {
  const [level, setLevel] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const seats = useSeats(level);
  const summary = useLiveData<SeatsSummary>('/seats/summary', { on: ['seats'], everySeconds: 60 });
  const attention = useLiveData<Attention>('/admin/attention', { on: ['sessions', 'queue'], everySeconds: 30 });

  const overstayed = useMemo(() => new Set(attention.data?.overstayed.map(({ seat }) => seat.id)), [attention.data]);
  const showSeat = useCallback((seat: SeatRef) => {
    setLevel(seat.level);
    setSelectedId(seat.id);
  }, []);

  return (
    <main className="grid gap-x-10 gap-y-8 p-6 xl:grid-cols-[1fr_23rem]">
      <h1 className="sr-only">Seat map</h1>
      <section aria-label="Seat map" className="min-w-0">
        <div role="tablist" aria-label="Level" className="mb-6 flex flex-wrap gap-2">
          {summary.data?.levels.map(({ level: number, totals }) => (
            <button
              key={number}
              type="button"
              role="tab"
              aria-selected={number === level}
              style={levelStyle(number)}
              onClick={() => {
                setLevel(number);
                setSelectedId(null);
              }}
              className="min-h-14 rounded-md border-2 border-(--level) px-5 py-1 text-left text-(--level) aria-selected:bg-(--level) aria-selected:text-paper"
            >
              <span className="block text-lg leading-tight font-extrabold">Level {number}</span>
              <span className="tabular-nums">{totals.available} free</span>
            </button>
          ))}
        </div>
        <Problem>{summary.error?.message}</Problem>
        {seats && <SeatMap seats={seats} overstayed={overstayed} selectedId={selectedId} onSelect={setSelectedId} />}
      </section>

      <aside className="grid content-start gap-10">
        {selectedId !== null && (
          <SeatPanel key={selectedId} seatId={selectedId} onClose={() => setSelectedId(null)} />
        )}
        <Problem>{attention.error?.message}</Problem>
        {attention.data && <AttentionLists attention={attention.data} onShowSeat={showSeat} />}
      </aside>
    </main>
  );
}
