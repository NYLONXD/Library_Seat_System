import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/prisma.service.js';
import { SeatLocker, type SeatRef } from '../seat-locker.js';
import type { SeatPreferences, SeatStrategy } from './seat-strategy.js';

/** Matches everything the student saved: a level, a zone letter, or both. */
@Injectable()
export class PreferredSeatStrategy implements SeatStrategy {
  constructor(private readonly locker: SeatLocker) {}

  async findAndLock(tx: Tx, preferences: SeatPreferences): Promise<SeatRef | null> {
    const { preferredLevel: level, preferredZone: zone } = preferences;
    if (level === null && zone === null) return null;
    return this.locker.lockInEmptiestZone(tx, { level, zone });
  }
}
