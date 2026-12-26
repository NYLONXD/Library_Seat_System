import type { Actor } from '../audit/audit.service.js';
import type { Tx } from '../database/prisma.service.js';
import type { GateEventType } from '../generated/prisma/client.js';
import type { CardHolder } from '../students/students.service.js';
import type { TapDecision } from './tap-result.js';

export interface TapContext {
  tx: Tx;
  /** The student, whose row is locked, or null if the card is unknown. */
  holder: CardHolder | null;
  /** The gate, for the audit log. */
  actor: Actor;
}

/**
 * Decides what one type of tap does. TapProcessor takes care of replays, double taps and
 * the transaction, so a new type of tap needs only a new handler.
 */
export interface TapHandler {
  readonly type: GateEventType;
  decide(context: TapContext): Promise<TapDecision>;
}
