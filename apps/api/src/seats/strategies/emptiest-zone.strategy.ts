import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/prisma.service.js';
import { SeatLocker, type SeatRef } from '../seat-locker.js';
import type { SeatStrategy } from './seat-strategy.js';

/** Considers every seat in the library. */
@Injectable()
export class EmptiestZoneStrategy implements SeatStrategy {
  constructor(private readonly locker: SeatLocker) {}

  async findAndLock(tx: Tx): Promise<SeatRef | null> {
    return this.locker.lockInEmptiestZone(tx);
  }
}
