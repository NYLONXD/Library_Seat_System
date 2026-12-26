import { Injectable } from '@nestjs/common';
import { type Actor, type AuditAction, AuditService } from '../audit/audit.service.js';
import { addMinutes, Clock } from '../common/clock.js';
import type { Tx } from '../database/prisma.service.js';
import type { Prisma, SessionEndReason, SessionStatus } from '../generated/prisma/client.js';
import { OpeningHours } from '../hours/opening-hours.js';
import { type SeatRef, seatRefFields } from '../seats/seat-locker.js';
import type { Settings } from '../settings/settings.schema.js';
import { SettingsService } from '../settings/settings.service.js';
import { SeatHandoverService } from '../waitlist/seat-handover.service.js';
import { WaitlistService } from '../waitlist/waitlist.service.js';

export interface OpenSession {
  id: string;
  studentId: string;
  status: SessionStatus;
  startedAt: Date;
  expectedEndAt: Date;
  /** Set only while the student is on a break. */
  breakEndsAt: Date | null;
  seat: SeatRef;
}

export type ExtensionRefusal = 'on_break' | 'waitlist_not_empty' | 'closing_time';

/** The new end time if the session is extended now, or why it cannot be. */
export type ExtensionOffer = { until: Date } | { refusal: ExtensionRefusal };

const openSessionFields = {
  id: true,
  studentId: true,
  status: true,
  startedAt: true,
  expectedEndAt: true,
  breakEndsAt: true,
  seat: { select: seatRefFields },
} as const;

/** Everything that can happen to a session. Callers lock the student first. */
@Injectable()
export class SessionsService {
  constructor(
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly hours: OpeningHours,
    private readonly waitlist: WaitlistService,
    private readonly handover: SeatHandoverService,
    private readonly audit: AuditService,
  ) {}

  /** The student's session that has not ended, including one on a break. */
  async findOpen(tx: Tx, studentId: string): Promise<OpenSession | null> {
    return tx.session.findFirst({ where: { studentId, endedAt: null }, select: openSessionFields });
  }

  /** Starts a session on a seat the caller has already marked occupied in this transaction. */
  async start(tx: Tx, studentId: string, seat: SeatRef, actor: Actor): Promise<OpenSession> {
    const settings = await this.settings.load(tx);
    const startedAt = this.clock.now();
    const session = await tx.session.create({
      data: {
        studentId,
        seatId: seat.id,
        startedAt,
        expectedEndAt: this.endTime(startedAt, settings.sessionMinutes, settings),
      },
      select: { id: true, status: true, startedAt: true, expectedEndAt: true, breakEndsAt: true },
    });
    const started = { ...session, studentId, seat };
    await this.record(tx, 'session.started', started, actor);
    return started;
  }

  /** Holds the seat while the student is out. The session's own end time does not move. */
  async startBreak(tx: Tx, session: OpenSession, actor: Actor): Promise<OpenSession> {
    const { breakMinutes } = await this.settings.load(tx);
    const change = { status: 'on_break', breakEndsAt: addMinutes(this.clock.now(), breakMinutes) } as const;
    await tx.session.update({ where: { id: session.id }, data: change });
    await tx.seat.update({ where: { id: session.seat.id }, data: { status: 'held' } });
    await this.record(tx, 'session.break_started', session, actor, { until: change.breakEndsAt.toISOString() });
    return { ...session, ...change };
  }

  async resume(tx: Tx, session: OpenSession, actor: Actor): Promise<OpenSession> {
    const change = { status: 'active', breakEndsAt: null } as const;
    await tx.session.update({ where: { id: session.id }, data: change });
    await tx.seat.update({ where: { id: session.seat.id }, data: { status: 'occupied' } });
    await this.record(tx, 'session.resumed', session, actor);
    return { ...session, ...change };
  }

  /** The extra time starts at the current end, or now if the session has already overstayed. */
  async extensionOffer(tx: Tx, session: OpenSession): Promise<ExtensionOffer> {
    if (session.status === 'on_break') return { refusal: 'on_break' };
    const settings = await this.settings.load(tx);
    const now = this.clock.now();
    const { closesAt } = this.hours.on(now, settings);
    if (session.expectedEndAt >= closesAt || now >= closesAt) return { refusal: 'closing_time' };
    if (!(await this.waitlist.isEmpty(tx))) return { refusal: 'waitlist_not_empty' };
    const from = session.expectedEndAt > now ? session.expectedEndAt : now;
    return { until: this.endTime(from, settings.extensionMinutes, settings) };
  }

  /** Extends the session if it is allowed, and returns what was decided. */
  async extend(tx: Tx, session: OpenSession, actor: Actor): Promise<ExtensionOffer> {
    // With the lock, nobody can join the waitlist between the check and the extension.
    await this.waitlist.lock(tx);
    const offer = await this.extensionOffer(tx, session);
    if ('until' in offer) {
      await tx.session.update({
        where: { id: session.id },
        data: { expectedEndAt: offer.until, overstayFlaggedAt: null },
      });
      await this.record(tx, 'session.extended', session, actor, { until: offer.until.toISOString() });
    }
    return offer;
  }

  /** Ends the session and passes the seat on. */
  async end(tx: Tx, session: OpenSession, reason: SessionEndReason, actor: Actor): Promise<void> {
    await this.waitlist.lock(tx);
    await tx.session.update({
      where: { id: session.id },
      data: { status: 'ended', endedAt: this.clock.now(), endReason: reason },
    });
    await this.record(tx, 'session.ended', session, actor, { reason });
    await this.handover.handOver(tx, session.seat);
  }

  /** No session is expected to run past closing time, which also keeps waitlist ETAs honest. */
  private endTime(from: Date, minutes: number, settings: Settings): Date {
    const end = addMinutes(from, minutes);
    const { closesAt } = this.hours.on(this.clock.now(), settings);
    return end < closesAt ? end : closesAt;
  }

  private async record(
    tx: Tx,
    action: AuditAction,
    session: OpenSession,
    actor: Actor,
    details: Prisma.InputJsonObject = {},
  ): Promise<void> {
    await this.audit.record(tx, {
      action,
      actor,
      entityType: 'session',
      entityId: session.id,
      details: { studentId: session.studentId, seat: session.seat.code, ...details },
    });
  }
}
