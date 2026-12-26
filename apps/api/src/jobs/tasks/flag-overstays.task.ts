import { Injectable } from '@nestjs/common';
import { AuditService, SYSTEM } from '../../audit/audit.service.js';
import { Clock } from '../../common/clock.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { HousekeepingTask } from '../housekeeping-task.js';

/**
 * Flags sessions that are past their end time, for staff to look at. The seat is never
 * taken away here: only an exit tap, staff or closing time ends the session.
 */
@Injectable()
export class FlagOverstaysTask implements HousekeepingTask {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly audit: AuditService,
  ) {}

  run(): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const now = this.clock.now();
      const flagged = await tx.session.updateManyAndReturn({
        where: { endedAt: null, overstayFlaggedAt: null, expectedEndAt: { lte: now } },
        data: { overstayFlaggedAt: now },
        select: { id: true, studentId: true, seat: { select: { code: true } } },
      });
      if (flagged.length > 0) {
        await this.audit.record(
          tx,
          ...flagged.map(({ id, studentId, seat }) => ({
            action: 'session.overstayed' as const,
            actor: SYSTEM,
            entityType: 'session' as const,
            entityId: id,
            details: { studentId, seat: seat.code },
          })),
        );
      }
      return flagged.length;
    });
  }
}
