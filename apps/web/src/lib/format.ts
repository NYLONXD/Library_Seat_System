import type { SeatRef } from './types.ts';

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** For example 6:30 PM. */
export function formatTime(iso: string): string {
  return time.format(new Date(iso));
}

/** For example Level 2, zone C, seat 47. */
export function describeSeat(seat: Pick<SeatRef, 'level' | 'zone' | 'number'>): string {
  return `Level ${seat.level}, zone ${seat.zone}, seat ${seat.number}`;
}

/** For example 1st, 2nd, 3rd, 11th. */
export function ordinal(n: number): string {
  const rule = new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n);
  return `${n}${{ one: 'st', two: 'nd', few: 'rd', other: 'th', zero: 'th', many: 'th' }[rule]}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** For example 3 h 42 min, or 12 min. Rounds up, so it never says 0 min while time is left. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes} min`;
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
}

/** For example 9:05, for a countdown. */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
