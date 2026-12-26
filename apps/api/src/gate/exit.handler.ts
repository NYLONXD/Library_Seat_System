import { Injectable } from '@nestjs/common';
import { OffersService } from '../offers/offers.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import type { TapContext, TapHandler } from './tap-handler.js';
import type { TapDecision } from './tap-result.js';

/** Works for any card, blocked ones included, because nobody may be locked in. */
@Injectable()
export class ExitHandler implements TapHandler {
  readonly type = 'exit';

  constructor(
    private readonly sessions: SessionsService,
    private readonly offers: OffersService,
  ) {}

  async decide({ tx, holder, actor }: TapContext): Promise<TapDecision> {
    if (!holder) return { outcome: 'nothing_to_end' };

    const session = await this.sessions.findOpen(tx, holder.studentId);
    // Break was pressed first and this tap opens the gate, so the seat stays held.
    if (session?.status === 'on_break') return { outcome: 'already_on_break', session };
    if (session) {
      await this.sessions.end(tx, session, 'exit_tap', actor);
      return { outcome: 'exited' };
    }

    const entry = await this.offers.lockEntry(tx, holder.studentId, actor);
    if (!entry) return { outcome: 'nothing_to_end' };
    await this.offers.close(tx, entry, 'cancelled', actor);
    return { outcome: 'left_waitlist' };
  }
}
