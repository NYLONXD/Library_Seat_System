import { type KeyboardEvent, memo, useState } from 'react';
import type { Seat } from '../../lib/types.ts';
import { SEAT_LOOK, type SeatLook } from './seat-look.ts';

const COLUMNS = 15;

const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -COLUMNS,
  ArrowDown: COLUMNS,
};

/** One zone, standing on its shelf. Tab reaches a zone once, and the arrow keys move between its seats. */
export function ZoneGrid({
  zone,
  seats,
  overstayed,
  selectedId,
  onSelect,
}: {
  zone: string;
  seats: Seat[];
  overstayed: ReadonlySet<number>;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const [active, setActive] = useState(0);
  const free = seats.filter((seat) => seat.status === 'available').length;

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    // From the seat that has the focus. A screen reader can move it without a click or a key.
    const cells = [...event.currentTarget.querySelectorAll('button')];
    const from = cells.findIndex((cell) => cell === event.target);
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? cells.length - 1 : from + (STEPS[event.key] ?? Number.NaN);
    if (Number.isNaN(next)) return;
    event.preventDefault();
    if (next < 0 || next >= cells.length) return;
    setActive(next);
    cells[next]!.focus();
  };

  return (
    <section aria-label={`Zone ${zone}`}>
      <h2 className="mb-2 flex items-baseline justify-between">
        <span className="text-xl font-extrabold">Zone {zone}</span>
        <span className="tabular-nums">{free} free</span>
      </h2>
      <div className="grid grid-cols-[1.75rem_auto] border-b-4 border-brand pb-1.5">
        <ol aria-hidden className="grid text-xs text-ink-soft tabular-nums">
          {seats
            .filter((_, index) => index % COLUMNS === 0)
            .map((seat) => (
              <li key={seat.id} className="flex h-6 items-center">
                {seat.number}
              </li>
            ))}
        </ol>
        <div role="group" aria-label={`Seats in zone ${zone}`} className="grid grid-cols-[repeat(15,1.5rem)]" onKeyDown={move}>
          {seats.map((seat, index) => (
            <SeatCell
              key={seat.id}
              seat={seat}
              index={index}
              look={overstayed.has(seat.id) ? 'overstayed' : seat.status}
              isSelected={seat.id === selectedId}
              isTabStop={index === active}
              onSelect={onSelect}
              onActive={setActive}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

const SeatCell = memo(function SeatCell({
  seat,
  index,
  look,
  isSelected,
  isTabStop,
  onSelect,
  onActive,
}: {
  seat: Seat;
  index: number;
  look: SeatLook;
  isSelected: boolean;
  isTabStop: boolean;
  onSelect: (id: number) => void;
  onActive: (index: number) => void;
}) {
  return (
    <button
      type="button"
      title={seat.code}
      aria-label={`${seat.code}, ${SEAT_LOOK[look].name}`}
      aria-pressed={isSelected}
      tabIndex={isTabStop ? 0 : -1}
      onClick={() => {
        onActive(index);
        onSelect(seat.id);
      }}
      className="group grid size-6 place-items-center focus-visible:relative focus-visible:z-10"
    >
      <span
        className={`size-5 rounded-[3px] group-hover:scale-125 group-aria-pressed:scale-125 group-aria-pressed:outline-3 group-aria-pressed:outline-offset-1 group-aria-pressed:outline-hold ${SEAT_LOOK[look].className}`}
      />
    </button>
  );
});
