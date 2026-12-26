import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import type { SeatStatus } from '../generated/prisma/client.js';
import { type DayHours, OpeningHours } from '../hours/opening-hours.js';
import { SettingsService } from '../settings/settings.service.js';

export type SeatCounts = Record<SeatStatus, number>;

export interface SeatsSummary {
  hours: DayHours;
  /** Shown to students so that the screens match what an admin has set. */
  breakMinutes: number;
  waiting: number;
  totals: SeatCounts;
  levels: { level: number; totals: SeatCounts; zones: ({ zone: string } & SeatCounts)[] }[];
}

/** A student who has been offered a seat, as shown on the public displays. */
export interface SeatCall {
  /** Only the last four characters of the student number. */
  student: string;
  seat: string;
  level: number;
  expiresAt: Date;
}

const none = (): SeatCounts => ({ available: 0, held: 0, occupied: 0, blocked: 0 });

/** Everything here is public, so it must never include who is sitting where. */
@Injectable()
export class SeatMapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly hours: OpeningHours,
  ) {}

  async summary(): Promise<SeatsSummary> {
    const [groups, waiting, settings] = await Promise.all([
      this.prisma.seat.groupBy({ by: ['level', 'zone', 'status'], _count: true, orderBy: [{ level: 'asc' }, { zone: 'asc' }] }),
      this.prisma.waitlistEntry.count({ where: { status: 'waiting' } }),
      this.settings.load(this.prisma),
    ]);

    const totals = none();
    const levels: SeatsSummary['levels'] = [];
    for (const { level, zone, status, _count: count } of groups) {
      if (levels.at(-1)?.level !== level) levels.push({ level, totals: none(), zones: [] });
      const current = levels.at(-1)!;
      if (current.zones.at(-1)?.zone !== zone) current.zones.push({ zone, ...none() });
      current.zones.at(-1)![status] += count;
      current.totals[status] += count;
      totals[status] += count;
    }
    const hours = this.hours.on(this.clock.now(), settings);
    return { hours, breakMinutes: settings.breakMinutes, waiting, totals, levels };
  }

  seatsOn(level: number) {
    return this.prisma.seat.findMany({
      where: { level },
      select: { id: true, code: true, level: true, zone: true, number: true, status: true },
      orderBy: [{ zone: 'asc' }, { number: 'asc' }],
    });
  }

  async calls(): Promise<SeatCall[]> {
    const offers = await this.prisma.waitlistEntry.findMany({
      where: { status: 'offered', offerExpiresAt: { gt: this.clock.now() } },
      orderBy: { offerExpiresAt: 'asc' },
      select: {
        offerExpiresAt: true,
        student: { select: { studentNo: true } },
        offeredSeat: { select: { code: true, level: true } },
      },
    });
    return offers.map((offer) => ({
      student: offer.student.studentNo.slice(-4),
      seat: offer.offeredSeat!.code,
      level: offer.offeredSeat!.level,
      expiresAt: offer.offerExpiresAt!,
    }));
  }
}
