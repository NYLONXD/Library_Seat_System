import type { OpenSession } from '../sessions/sessions.service.js';
import type { Eta } from '../waitlist/eta.service.js';

export type RejectReason = 'unknown_card' | 'blocked_card' | 'library_closed';

/** What one tap led to. */
export type TapDecision =
  | {
      outcome: 'allocated' | 'already_seated' | 'resumed' | 'claimed' | 'break_started' | 'already_on_break';
      session: OpenSession;
    }
  | { outcome: 'waitlisted' | 'already_waiting'; waitlist: { position: number } & Eta }
  | { outcome: 'exited' | 'left_waitlist' | 'nothing_to_end' | 'ignored' | 'outdated' }
  | { outcome: 'rejected'; reason: RejectReason };

export type TapOutcome = TapDecision['outcome'];

/**
 * Whether the gate lets the student through.
 * Waiting students come in and sit on the sofas. Nobody is ever kept from leaving.
 */
const OPENS_GATE: Record<TapOutcome, boolean> = {
  allocated: true,
  already_seated: true,
  resumed: true,
  claimed: true,
  waitlisted: true,
  already_waiting: true,
  break_started: true,
  already_on_break: true,
  exited: true,
  left_waitlist: true,
  nothing_to_end: true,
  // The gate has already opened for these, so it must not open again.
  ignored: false,
  outdated: false,
  rejected: false,
};

export type TapResponse = TapDecision & {
  eventId: string;
  openGate: boolean;
  /** True when this event was already processed and the first answer is being repeated. */
  replayed: boolean;
};

export function toTapResponse(eventId: string, decision: TapDecision): TapResponse {
  return { eventId, openGate: OPENS_GATE[decision.outcome], replayed: false, ...decision };
}
