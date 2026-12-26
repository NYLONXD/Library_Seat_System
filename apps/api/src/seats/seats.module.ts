import { Module } from '@nestjs/common';
import { SeatAllocator } from './seat-allocator.js';
import { SeatLocker } from './seat-locker.js';
import { EmptiestZoneStrategy } from './strategies/emptiest-zone.strategy.js';
import { PreferredSeatStrategy } from './strategies/preferred-seat.strategy.js';
import { SEAT_STRATEGIES, type SeatStrategy } from './strategies/seat-strategy.js';

@Module({
  providers: [
    SeatLocker,
    PreferredSeatStrategy,
    EmptiestZoneStrategy,
    {
      // To change how seats are chosen, add a strategy class and put it in this list.
      provide: SEAT_STRATEGIES,
      useFactory: (...strategies: SeatStrategy[]) => strategies,
      inject: [PreferredSeatStrategy, EmptiestZoneStrategy],
    },
    SeatAllocator,
  ],
  exports: [SeatAllocator, SeatLocker],
})
export class SeatsModule {}
