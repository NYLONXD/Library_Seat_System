import { ConflictException, Injectable } from '@nestjs/common';
import type { Actor } from '../audit/audit.service.js';
import { PrismaService } from '../database/prisma.service.js';
import { OffersService } from '../offers/offers.service.js';
import type { SeatPreferences } from '../seats/strategies/seat-strategy.js';
import {
  type ExtensionOffer,
  type ExtensionRefusal,
  type OpenSession,
  SessionsService,
} from '../sessions/sessions.service.js';
import { StudentsService } from '../students/students.service.js';
import { type Eta, EtaService } from '../waitlist/eta.service.js';
import { type SeatOffer, WaitlistService } from '../waitlist/waitlist.service.js';

export interface MySession {
  session: OpenSession | null;
  /** What pressing Extend would do now. Null if there is no session. */
  extension: ExtensionOffer | null;
}

export type MyWaitlist =
  | { status: 'none' }
  | ({ status: 'waiting'; position: number } & Eta)
  | ({ status: 'offered' } & SeatOffer);

const REFUSAL_MESSAGE: Record<ExtensionRefusal, string> = {
  on_break: 'You cannot extend while you are on a break',
  waitlist_not_empty: 'Other students are waiting for a seat',
  closing_time: 'Your session already lasts until closing time',
};

/** What a signed-in student can see and do. */
@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
    private readonly sessions: SessionsService,
    private readonly waitlist: WaitlistService,
    private readonly offers: OffersService,
    private readonly eta: EtaService,
  ) {}

  async session(studentId: string): Promise<MySession> {
    const session = await this.sessions.findOpen(this.prisma, studentId);
    return { session, extension: session && (await this.sessions.extensionOffer(this.prisma, session)) };
  }

  async waitlistPlace(studentId: string): Promise<MyWaitlist> {
    const entry = await this.waitlist.findOpen(this.prisma, studentId);
    if (!entry) return { status: 'none' };
    if (entry.offer) return { status: 'offered', ...entry.offer };
    const position = await this.waitlist.positionOf(this.prisma, entry.id);
    return { status: 'waiting', position, ...(await this.eta.forPosition(this.prisma, position)) };
  }

  extend(studentId: string): Promise<OpenSession> {
    return this.prisma.$transaction(async (tx) => {
      await this.students.lock(tx, studentId);
      const session = await this.sessions.findOpen(tx, studentId);
      if (!session) throw new ConflictException('You have no seat to extend');
      const offer = await this.sessions.extend(tx, session, this.actor(studentId));
      if ('refusal' in offer) throw new ConflictException(REFUSAL_MESSAGE[offer.refusal]);
      return { ...session, expectedEndAt: offer.until };
    });
  }

  /** Takes the offered seat from the app. Tapping a card at any entry reader does the same. */
  async claim(studentId: string): Promise<OpenSession> {
    const session = await this.prisma.$transaction(async (tx) => {
      await this.students.lock(tx, studentId);
      const entry = await this.offers.lockEntry(tx, studentId, this.actor(studentId));
      return entry?.offer ? this.offers.claim(tx, entry, this.actor(studentId)) : null;
    });
    // Thrown after the commit, so that a late offer stays passed on to the next student.
    if (!session) throw new ConflictException('No seat is being held for you');
    return session;
  }

  preferences(studentId: string): Promise<SeatPreferences> {
    return this.prisma.student.findUniqueOrThrow({
      where: { id: studentId },
      select: { preferredLevel: true, preferredZone: true },
    });
  }

  async savePreferences(studentId: string, preferences: SeatPreferences): Promise<SeatPreferences> {
    const { preferredLevel, preferredZone } = preferences;
    const exists = await this.prisma.seat.findFirst({
      where: { level: preferredLevel ?? undefined, zone: preferredZone ?? undefined },
      select: { id: true },
    });
    if (!exists) throw new ConflictException('There is no such level or zone');
    await this.prisma.student.update({ where: { id: studentId }, data: { preferredLevel, preferredZone } });
    return { preferredLevel, preferredZone };
  }

  private actor(studentId: string): Actor {
    return { type: 'student', id: studentId };
  }
}
