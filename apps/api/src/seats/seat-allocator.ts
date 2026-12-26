import { Inject, Injectable } from '@nestjs/common';
import type { Tx } from '../database/prisma.service.js';
import type { SeatRef } from './seat-locker.js';
import { SEAT_STRATEGIES, type SeatPreferences, type SeatStrategy } from './strategies/seat-strategy.js';

@Injectable()
export class SeatAllocator {
  constructor(@Inject(SEAT_STRATEGIES) private readonly strategies: readonly SeatStrategy[]) {}

  /** Takes the first seat any strategy finds and marks it occupied. Null means the library is full. */
  async take(tx: Tx, preferences: SeatPreferences): Promise<SeatRef | null> {
    for (const strategy of this.strategies) {
      const seat = await strategy.findAndLock(tx, preferences);
      if (seat) {
        await tx.seat.update({ where: { id: seat.id }, data: { status: 'occupied' } });
        return seat;
      }
    }
    return null;
  }
}
