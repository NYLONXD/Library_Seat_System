import { describeSeat } from '../lib/format.ts';
import type { SeatRef } from '../lib/types.ts';

const SIZES = {
  /** Read from across a gate. */
  hero: 'rounded-xl px-[0.4em] pt-[0.26em] pb-[0.2em] text-[min(19vh,20vw)] portrait:text-[min(12.5vh,20vw)]',
  /** Read in the hand. */
  phone: 'rounded-lg px-6 pt-4 pb-3 text-7xl',
};

/** A seat code the way a library writes a call number: stacked on a white label. */
export function SpineLabel({ seat, size }: { seat: SeatRef; size: keyof typeof SIZES }) {
  return (
    <div
      role="img"
      aria-label={describeSeat(seat)}
      className={`shelved inline-grid w-fit bg-paper leading-[0.98] font-extrabold tracking-tight text-ink ${SIZES[size]}`}
    >
      <span>L{seat.level}</span>
      <span>{seat.zone}</span>
      <span>{String(seat.number).padStart(3, '0')}</span>
    </div>
  );
}
