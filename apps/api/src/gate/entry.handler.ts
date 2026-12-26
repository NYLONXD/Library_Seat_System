import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { OpeningHours } from '../hours/opening-hours.js';
import { OffersService } from '../offers/offers.service.js';
import { SeatAllocator } from '../seats/seat-allocator.js';
import type { SeatRef } from '../seats/seat-locker.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { EtaService } from '../waitlist/eta.service.js';
import { WaitlistService } from '../waitlist/waitlist.service.js';
import type { CardHolder } from '../students/students.service.js';
import type { TapContext, TapHandler } from './tap-handler.js';
import type { TapDecision } from './tap-result.js';

/** Also used by the readers near the sofas, where waiting students claim a seat they are offered. */
@Injectable()
export class EntryHandler implements TapHandler {
  readonly type = 'entry';

  constructor(
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly hours: OpeningHours,
    private readonly allocator: SeatAllocator,
    private readonly sessions: SessionsService,
    private readonly waitlist: WaitlistService,
    private readonly offers: OffersService,
    private readonly eta: EtaService,
  ) {}

  async decide({ tx, holder, actor }: TapContext): Promise<TapDecision> {
    if (!holder) return { outcome: 'rejected', reason: 'unknown_card' };
    if (holder.cardStatus === 'blocked') return { outcome: 'rejected', reason: 'blocked_card' };

    const now = this.clock.now();
    if (!this.hours.on(now, await this.settings.load(tx)).isOpen) {
      return { outcome: 'rejected', reason: 'library_closed' };
    }

    const { studentId } = holder;
    const session = await this.sessions.findOpen(tx, studentId);
    if (session && !session.breakEndsAt) return { outcome: 'already_seated', session };
    if (session?.breakEndsAt) {
      if (now < session.breakEndsAt) {
        return { outcome: 'resumed', session: await this.sessions.resume(tx, session, actor) };
      }
      // Back too late, but before the background job noticed. Same result as if it had.
      await this.sessions.end(tx, session, 'break_expired', actor);
    }

    if (await this.waitlist.findOpen(tx, studentId)) {
      const entry = await this.offers.lockEntry(tx, studentId, actor);
      if (entry?.offer) return { outcome: 'claimed', session: await this.offers.claim(tx, entry, actor) };
      if (entry) return this.waiting(tx, 'already_waiting', await this.waitlist.positionOf(tx, entry.id));
    }

    let seat = await this.takeSeat(tx, holder);
    if (!seat) {
      // A seat may have been freed just now by someone who saw an empty queue. With the
      // queue locked that can no longer happen, so look once more before joining it.
      await this.waitlist.lock(tx);
      seat = await this.takeSeat(tx, holder);
    }
    if (!seat) return this.waiting(tx, 'waitlisted', await this.waitlist.join(tx, studentId, actor));
    return { outcome: 'allocated', session: await this.sessions.start(tx, studentId, seat, actor) };
  }

  /** First come, first served: nobody takes a free seat while others are already waiting. */
  private async takeSeat(tx: TapContext['tx'], holder: CardHolder): Promise<SeatRef | null> {
    return (await this.waitlist.hasWaiting(tx)) ? null : this.allocator.take(tx, holder);
  }

  private async waiting(
    tx: TapContext['tx'],
    outcome: 'waitlisted' | 'already_waiting',
    position: number,
  ): Promise<TapDecision> {
    return { outcome, waitlist: { position, ...(await this.eta.forPosition(tx, position)) } };
  }
}
