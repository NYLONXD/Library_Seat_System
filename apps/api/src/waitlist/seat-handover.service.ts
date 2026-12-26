import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/prisma.service.js';
import type { SeatRef } from '../seats/seat-locker.js';
import { WaitlistService } from './waitlist.service.js';

/** The one place that decides what happens to a seat nobody is using any more. */
@Injectable()
export class SeatHandoverService {
  constructor(private readonly waitlist: WaitlistService) {}

  /** Holds the seat for the first waiting student, or makes it available. Needs the waitlist lock. */
  async handOver(tx: Tx, seat: SeatRef): Promise<void> {
    if (!(await this.waitlist.offerToNext(tx, seat))) {
      await tx.seat.update({ where: { id: seat.id }, data: { status: 'available' } });
    }
  }
}
