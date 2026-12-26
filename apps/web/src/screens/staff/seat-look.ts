import type { SeatStatus } from '../../lib/types.ts';

export type SeatLook = SeatStatus | 'overstayed';

/**
 * Each kind of seat differs in shape as well as colour: empty, filled, half filled,
 * crossed out, or with a dot. The map can be read without telling the colours apart.
 */
export const SEAT_LOOK: Record<SeatLook, { name: string; className: string }> = {
  available: { name: 'Free', className: 'border-2 border-ink bg-paper' },
  occupied: { name: 'Taken', className: 'bg-ink' },
  held: {
    name: 'Held',
    className: 'border-2 border-ink bg-[linear-gradient(to_top,var(--color-hold)_55%,var(--color-paper)_55%)]',
  },
  overstayed: {
    name: 'Past its time',
    className: 'bg-alert bg-[radial-gradient(circle,var(--color-paper)_28%,transparent_32%)]',
  },
  blocked: {
    name: 'Blocked',
    className:
      'border-2 border-steel-dark bg-[linear-gradient(45deg,transparent_44%,var(--color-steel-dark)_44%,var(--color-steel-dark)_56%,transparent_56%)]',
  },
};
