import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type Actor, AuditService } from '../audit/audit.service.js';
import { PrismaService, type Tx } from '../database/prisma.service.js';
import type { SeatStatus } from '../generated/prisma/client.js';
import { type SeatRef, seatRefFields } from '../seats/seat-locker.js';
import { SessionsService } from '../sessions/sessions.service.js';
import type { Settings } from '../settings/settings.schema.js';
import { SettingsService } from '../settings/settings.service.js';
import { StudentsService } from '../students/students.service.js';
import { SeatHandoverService } from '../waitlist/seat-handover.service.js';
import { WaitlistService } from '../waitlist/waitlist.service.js';

const student = { select: { studentNo: true, name: true } } as const;
const sessionFields = {
  id: true,
  status: true,
  startedAt: true,
  expectedEndAt: true,
  breakEndsAt: true,
  overstayFlaggedAt: true,
  student,
} as const;

/** What staff can see and do. */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
    private readonly sessions: SessionsService,
    private readonly waitlist: WaitlistService,
    private readonly handover: SeatHandoverService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Sessions flagged as overstayed, longest first, and the queue in order. */
  async attention() {
    const [overstayed, queue] = await Promise.all([
      this.prisma.session.findMany({
        where: { endedAt: null, overstayFlaggedAt: { not: null } },
        orderBy: { expectedEndAt: 'asc' },
        select: { ...sessionFields, seat: { select: seatRefFields } },
      }),
      this.prisma.waitlistEntry.findMany({
        where: { status: { in: ['waiting', 'offered'] } },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          status: true,
          joinedAt: true,
          offerExpiresAt: true,
          student,
          offeredSeat: { select: { code: true } },
        },
      }),
    ]);
    return { overstayed, queue };
  }

  /** A seat with whoever is using it or has it on hold. */
  async seat(id: number) {
    const seat = await this.prisma.seat.findUnique({
      where: { id },
      select: {
        ...seatRefFields,
        status: true,
        sessions: { where: { endedAt: null }, select: sessionFields },
        offers: { where: { status: 'offered' }, select: { offerExpiresAt: true, student } },
      },
    });
    if (!seat) throw new NotFoundException('No such seat');
    const { sessions, offers, ...rest } = seat;
    return { ...rest, session: sessions[0] ?? null, offer: offers[0] ?? null };
  }

  async block(seatId: number, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const seat = await this.lockSeat(tx, seatId);
      if (seat.status === 'blocked') return;
      if (seat.status !== 'available') {
        throw new ConflictException('This seat is in use. Release its session first.');
      }
      await tx.seat.update({ where: { id: seatId }, data: { status: 'blocked' } });
      await this.recordSeat(tx, 'seat.blocked', seat, actor);
    });
  }

  async unblock(seatId: number, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.waitlist.lock(tx);
      const seat = await this.lockSeat(tx, seatId);
      if (seat.status !== 'blocked') return;
      await this.recordSeat(tx, 'seat.unblocked', seat, actor);
      await this.handover.handOver(tx, seat);
    });
  }

  async release(sessionId: string, actor: Actor): Promise<void> {
    const found = await this.prisma.session.findUnique({ where: { id: sessionId }, select: { studentId: true } });
    if (!found) throw new NotFoundException('No such session');
    await this.prisma.$transaction(async (tx) => {
      await this.students.lock(tx, found.studentId);
      const session = await this.sessions.findOpen(tx, found.studentId);
      if (session?.id !== sessionId) throw new ConflictException('This session has already ended');
      await this.sessions.end(tx, session, 'staff_release', actor);
    });
  }

  loadSettings(): Promise<Settings> {
    return this.settings.load(this.prisma);
  }

  saveSettings(settings: Settings, actor: Actor): Promise<Settings> {
    return this.prisma.$transaction((tx) => this.settings.replace(tx, settings, actor));
  }

  private async lockSeat(tx: Tx, id: number): Promise<SeatRef & { status: SeatStatus }> {
    const rows = await tx.$queryRaw<(SeatRef & { status: SeatStatus })[]>`
      SELECT id, code, level, zone, number, status::text AS status FROM seats WHERE id = ${id} FOR UPDATE`;
    if (!rows[0]) throw new NotFoundException('No such seat');
    return rows[0];
  }

  private recordSeat(tx: Tx, action: 'seat.blocked' | 'seat.unblocked', seat: SeatRef, actor: Actor) {
    return this.audit.record(tx, {
      action,
      actor,
      entityType: 'seat',
      entityId: seat.id,
      details: { seat: seat.code },
    });
  }
}
