import { memo } from 'react';
import type { Seat, SeatStatus } from '../../lib/types.ts';

/** Books are not all the same height. The same seat always gets the same one. */
const heightOf = (seat: Seat) => 68 + ((Math.imul(seat.id, 2654435761) >>> 16) % 33);

const LOOK: Record<SeatStatus, string> = {
  occupied: 'bg-paper',
  held: 'bg-hold',
  available: 'bg-transparent',
  blocked: 'bg-paper/25',
};

/** A zone as a shelf: every taken seat is a book, and every gap is a free seat. */
export const Bookshelf = memo(function Bookshelf({ seats }: { seats: Seat[] }) {
  return (
    <div aria-hidden className="flex h-full items-end gap-[1px] border-b-[0.5vh] border-paper">
      {seats.map((seat) => (
        <span
          key={seat.id}
          style={{ height: `${heightOf(seat)}%` }}
          className={`flex-1 rounded-t-[2px] transition-colors duration-500 ${LOOK[seat.status]}`}
        />
      ))}
    </div>
  );
});
