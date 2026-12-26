import { Injectable } from '@nestjs/common';
import { type Actor, AuditService, SYSTEM } from '../audit/audit.service.js';
import { addMinutes, Clock } from '../common/clock.js';
import type { Tx } from '../database/prisma.service.js';
import { type SeatRef, seatRefFields } from '../seats/seat-locker.js';
import { SettingsService } from '../settings/settings.service.js';

export interface SeatOffer {
  seat: SeatRef;
  expiresAt: Date;
}

export interface OpenEntry {
  id: number;
  studentId: string;
  /** Set when a seat is being held for this student. */
  offer: SeatOffer | null;
}

export type CloseReason = 'fulfilled' | 'expired' | 'cancelled';

const CLOSE_ACTION = {
  fulfilled: 'waitlist.claimed',
  expired: 'waitlist.offer_expired',
  cancelled: 'waitlist.left',
} as const;

/** Any fixed number works. It only has to differ from other advisory locks in this database. */
const WAITLIST_LOCK = 7_301_001;

/**
 * The queue itself. It knows nothing about sessions.
 *
 * Every method that changes the queue needs `lock` first. Always lock the student before
 * the queue, and the queue before changing sessions or seats, so two transactions can
 * never wait for each other.
 */
@Injectable()
export class WaitlistService {
  constructor(
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Lets one transaction at a time change the queue, so order and positions are exact. */
  async lock(tx: Tx): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${WAITLIST_LOCK})`;
  }

  async hasWaiting(tx: Tx): Promise<boolean> {
    return (await tx.waitlistEntry.findFirst({ where: { status: 'waiting' }, select: { id: true } })) !== null;
  }

  /** True if nobody is waiting and nobody has been offered a seat. */
  async isEmpty(tx: Tx): Promise<boolean> {
    const open = await tx.waitlistEntry.findFirst({
      where: { status: { in: ['waiting', 'offered'] } },
      select: { id: true },
    });
    return open === null;
  }

  async findOpen(tx: Tx, studentId: string): Promise<OpenEntry | null> {
    const entry = await tx.waitlistEntry.findFirst({
      where: { studentId, status: { in: ['waiting', 'offered'] } },
      select: { id: true, status: true, offerExpiresAt: true, offeredSeat: { select: seatRefFields } },
    });
    if (!entry) return null;
    const offer =
      entry.status === 'offered' ? { seat: entry.offeredSeat!, expiresAt: entry.offerExpiresAt! } : null;
    return { id: entry.id, studentId, offer };
  }

  /** 1 is the next student to be offered a seat. */
  async positionOf(tx: Tx, entryId: number): Promise<number> {
    return tx.waitlistEntry.count({ where: { status: 'waiting', id: { lte: entryId } } });
  }

  /** Adds the student to the end of the queue and returns their position. */
  async join(tx: Tx, studentId: string, actor: Actor): Promise<number> {
    // The subquery does not see the row being inserted, so the student is one after it.
    const [place] = await tx.$queryRaw<[{ id: number; position: number }]>`
      INSERT INTO waitlist (student_id, joined_at)
      VALUES (${studentId}::uuid, ${this.clock.now()})
      RETURNING id, (SELECT count(*)::int + 1 FROM waitlist WHERE status = 'waiting') AS position`;
    await this.audit.record(tx, {
      action: 'waitlist.joined',
      actor,
      entityType: 'waitlist',
      entityId: place.id,
      details: { studentId, position: place.position },
    });
    return place.position;
  }

  /** Holds the seat for the first waiting student. Returns false if nobody is waiting. */
  async offerToNext(tx: Tx, seat: SeatRef): Promise<boolean> {
    const next = await tx.waitlistEntry.findFirst({
      where: { status: 'waiting' },
      orderBy: { id: 'asc' },
      select: { id: true, studentId: true },
    });
    if (!next) return false;

    const { offerMinutes } = await this.settings.load(tx);
    const offerExpiresAt = addMinutes(this.clock.now(), offerMinutes);
    await tx.waitlistEntry.update({
      where: { id: next.id },
      data: { status: 'offered', offeredSeatId: seat.id, offerExpiresAt },
    });
    await tx.seat.update({ where: { id: seat.id }, data: { status: 'held' } });
    await this.audit.record(tx, {
      action: 'waitlist.offered',
      actor: SYSTEM,
      entityType: 'waitlist',
      entityId: next.id,
      details: { studentId: next.studentId, seat: seat.code, expiresAt: offerExpiresAt.toISOString() },
    });
    return true;
  }

  async close(tx: Tx, entry: OpenEntry, reason: CloseReason, actor: Actor): Promise<void> {
    await tx.waitlistEntry.update({
      where: { id: entry.id },
      data: { status: reason, closedAt: this.clock.now() },
    });
    await this.audit.record(tx, {
      action: CLOSE_ACTION[reason],
      actor,
      entityType: 'waitlist',
      entityId: entry.id,
      details: { studentId: entry.studentId, seat: entry.offer?.seat.code ?? null },
    });
  }
}
