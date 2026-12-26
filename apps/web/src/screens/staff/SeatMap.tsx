import { useMemo } from 'react';
import type { Seat } from '../../lib/types.ts';
import { SEAT_LOOK } from './seat-look.ts';
import { ZoneGrid } from './ZoneGrid.tsx';

export function SeatMap({
  seats,
  overstayed,
  selectedId,
  onSelect,
}: {
  seats: Seat[];
  overstayed: ReadonlySet<number>;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const zones = useMemo(() => Object.entries(Object.groupBy(seats, (seat) => seat.zone)) as [string, Seat[]][], [seats]);

  return (
    <>
      <ul aria-label="What the map shows" className="mb-6 flex flex-wrap gap-x-6 gap-y-2">
        {Object.entries(SEAT_LOOK).map(([look, { name, className }]) => (
          <li key={look} className="flex items-center gap-2">
            <span aria-hidden className={`size-5 rounded-[3px] ${className}`} />
            {name}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-10 gap-y-9">
        {zones.map(([zone, list]) => (
          <ZoneGrid
            key={zone}
            zone={zone}
            seats={list}
            overstayed={overstayed}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </>
  );
}
