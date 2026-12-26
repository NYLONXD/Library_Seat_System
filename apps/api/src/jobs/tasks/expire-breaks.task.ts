import { Injectable } from '@nestjs/common';
import { SYSTEM } from '../../audit/audit.service.js';
import { Clock } from '../../common/clock.js';
import { PrismaService } from '../../database/prisma.service.js';
import { SessionsService } from '../../sessions/sessions.service.js';
import { StudentsService } from '../../students/students.service.js';
import type { HousekeepingTask } from '../housekeeping-task.js';

/** Releases the seats of students who did not come back from their break in time. */
@Injectable()
export class ExpireBreaksTask implements HousekeepingTask {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly students: StudentsService,
    private readonly sessions: SessionsService,
  ) {}

  async run(): Promise<number> {
    const now = this.clock.now();
    const late = await this.prisma.session.findMany({
      where: { status: 'on_break', breakEndsAt: { lte: now } },
      select: { studentId: true },
      orderBy: { breakEndsAt: 'asc' },
    });

    let ended = 0;
    for (const { studentId } of late) {
      await this.prisma.$transaction(async (tx) => {
        await this.students.lock(tx, studentId);
        // Read again under the lock: the student may have tapped in a moment ago.
        const session = await this.sessions.findOpen(tx, studentId);
        if (!session?.breakEndsAt || session.breakEndsAt > now) return;
        await this.sessions.end(tx, session, 'break_expired', SYSTEM);
        ended++;
      });
    }
    return ended;
  }
}
