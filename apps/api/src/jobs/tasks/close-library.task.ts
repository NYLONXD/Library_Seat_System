import { Injectable } from '@nestjs/common';
import { AuditService, SYSTEM } from '../../audit/audit.service.js';
import { Clock } from '../../common/clock.js';
import { PrismaService } from '../../database/prisma.service.js';
import { OpeningHours } from '../../hours/opening-hours.js';
import { SettingsService } from '../../settings/settings.service.js';
import { WaitlistService } from '../../waitlist/waitlist.service.js';
import type { HousekeepingTask } from '../housekeeping-task.js';

/** Ends every session and empties the queue at closing time. */
@Injectable()
export class CloseLibraryTask implements HousekeepingTask {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly hours: OpeningHours,
    private readonly waitlist: WaitlistService,
    private readonly audit: AuditService,
  ) {}

  run(): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const now = this.clock.now();
      const closing = this.hours.lastClosing(now, await this.settings.load(tx));
      await this.waitlist.lock(tx);

      // One statement for the whole library. Thousands of separate ones would take minutes.
      const [counts] = await tx.$queryRaw<[{ sessions: number; waiting: number }]>`
        WITH ended AS (
          UPDATE sessions SET status = 'ended', ended_at = ${now}, end_reason = 'closing_time'
          WHERE ended_at IS NULL AND started_at < ${closing}
          RETURNING seat_id
        ), cancelled AS (
          UPDATE waitlist SET status = 'cancelled', closed_at = ${now}
          WHERE status IN ('waiting', 'offered') AND joined_at < ${closing}
          RETURNING offered_seat_id AS seat_id
        ), freed AS (
          UPDATE seats SET status = 'available'
          WHERE id IN (SELECT seat_id FROM ended UNION SELECT seat_id FROM cancelled)
        )
        SELECT (SELECT count(*)::int FROM ended) AS sessions, (SELECT count(*)::int FROM cancelled) AS waiting`;

      const total = counts.sessions + counts.waiting;
      if (total > 0) {
        await this.audit.record(tx, {
          action: 'library.closed',
          actor: SYSTEM,
          entityType: 'library',
          entityId: closing.toISOString(),
          details: counts,
        });
      }
      return total;
    });
  }
}
