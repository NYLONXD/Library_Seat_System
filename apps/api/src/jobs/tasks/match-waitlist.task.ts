import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { SeatLocker } from '../../seats/seat-locker.js';
import { WaitlistService } from '../../waitlist/waitlist.service.js';
import type { HousekeepingTask } from '../housekeeping-task.js';

/**
 * Offers available seats to waiting students. Freed seats are offered straight away, so
 * this is a safety net, for example after a seat is changed directly in the database.
 */
@Injectable()
export class MatchWaitlistTask implements HousekeepingTask {
  constructor(
    private readonly prisma: PrismaService,
    private readonly waitlist: WaitlistService,
    private readonly locker: SeatLocker,
  ) {}

  async run(): Promise<number> {
    let offered = 0;
    while (await this.offerOne()) offered++;
    return offered;
  }

  private offerOne(): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.waitlist.hasWaiting(tx))) return false;
      await this.waitlist.lock(tx);
      const seat = await this.locker.lockInEmptiestZone(tx);
      return seat !== null && this.waitlist.offerToNext(tx, seat);
    });
  }
}
