import { Injectable } from '@nestjs/common';
import type { Actor } from '../audit/audit.service.js';
import { Clock } from '../common/clock.js';
import type { Tx } from '../database/prisma.service.js';
import { type OpenSession, SessionsService } from '../sessions/sessions.service.js';
import { SeatHandoverService } from '../waitlist/seat-handover.service.js';
import { type OpenEntry, WaitlistService } from '../waitlist/waitlist.service.js';

/** What a student, or time running out, can do to a place in the queue. Callers lock the student first. */
@Injectable()
export class OffersService {
  constructor(
    private readonly clock: Clock,
    private readonly waitlist: WaitlistService,
    private readonly handover: SeatHandoverService,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * The student's open entry, read under the queue lock so that it cannot change afterwards.
   * An offer that has run out is closed here, without waiting for the background job.
   */
  async lockEntry(tx: Tx, studentId: string, actor: Actor): Promise<OpenEntry | null> {
    await this.waitlist.lock(tx);
    const entry = await this.waitlist.findOpen(tx, studentId);
    if (entry?.offer && entry.offer.expiresAt <= this.clock.now()) {
      await this.close(tx, entry, 'expired', actor);
      return null;
    }
    return entry;
  }

  /** Turns an offer into a session on the held seat. */
  async claim(tx: Tx, entry: OpenEntry, actor: Actor): Promise<OpenSession> {
    if (!entry.offer) throw new Error(`Waitlist entry ${entry.id} has no offer to claim`);
    await this.waitlist.close(tx, entry, 'fulfilled', actor);
    await tx.seat.update({ where: { id: entry.offer.seat.id }, data: { status: 'occupied' } });
    return this.sessions.start(tx, entry.studentId, entry.offer.seat, actor);
  }

  /** Takes the student out of the queue. A seat held for them goes to the next student. */
  async close(tx: Tx, entry: OpenEntry, reason: 'expired' | 'cancelled', actor: Actor): Promise<void> {
    await this.waitlist.close(tx, entry, reason, actor);
    if (entry.offer) await this.handover.handOver(tx, entry.offer.seat);
  }
}
