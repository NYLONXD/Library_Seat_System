import { Injectable } from '@nestjs/common';
import { SessionsService } from '../sessions/sessions.service.js';
import type { TapContext, TapHandler } from './tap-handler.js';
import type { TapDecision } from './tap-result.js';

/** The student pressed Break at the exit gate and tapped their card. */
@Injectable()
export class BreakHandler implements TapHandler {
  readonly type = 'break';

  constructor(private readonly sessions: SessionsService) {}

  async decide({ tx, holder, actor }: TapContext): Promise<TapDecision> {
    const session = holder && (await this.sessions.findOpen(tx, holder.studentId));
    if (!session) return { outcome: 'nothing_to_end' };
    // A second press must not restart the 20 minutes.
    if (session.status === 'on_break') return { outcome: 'already_on_break', session };
    return { outcome: 'break_started', session: await this.sessions.startBreak(tx, session, actor) };
  }
}
