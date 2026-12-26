import { Injectable } from '@nestjs/common';
import { SYSTEM } from '../../audit/audit.service.js';
import { Clock } from '../../common/clock.js';
import { PrismaService } from '../../database/prisma.service.js';
import { OffersService } from '../../offers/offers.service.js';
import { StudentsService } from '../../students/students.service.js';
import type { HousekeepingTask } from '../housekeeping-task.js';

/** Passes a held seat to the next student when the one it was offered to did not claim it. */
@Injectable()
export class ExpireOffersTask implements HousekeepingTask {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly students: StudentsService,
    private readonly offers: OffersService,
  ) {}

  async run(): Promise<number> {
    const late = await this.prisma.waitlistEntry.findMany({
      where: { status: 'offered', offerExpiresAt: { lte: this.clock.now() } },
      select: { studentId: true },
      orderBy: { id: 'asc' },
    });
    for (const { studentId } of late) {
      await this.prisma.$transaction(async (tx) => {
        await this.students.lock(tx, studentId);
        await this.offers.lockEntry(tx, studentId, SYSTEM); // closes the offer if it is still open and late
      });
    }
    return late.length;
  }
}
