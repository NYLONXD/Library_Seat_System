import type { Tx } from '../../database/prisma.service.js';
import type { SeatRef } from '../seat-locker.js';

export interface SeatPreferences {
  preferredLevel: number | null;
  preferredZone: string | null;
}

/** One way of choosing a seat. Returns a seat locked in `tx`, or null to let the next one try. */
export interface SeatStrategy {
  findAndLock(tx: Tx, preferences: SeatPreferences): Promise<SeatRef | null>;
}

/** Injection token for the strategies, in the order they are tried. */
export const SEAT_STRATEGIES = Symbol('SEAT_STRATEGIES');
