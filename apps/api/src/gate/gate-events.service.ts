import { ConflictException, Injectable } from '@nestjs/common';
import { addSeconds, Clock } from '../common/clock.js';
import type { Tx } from '../database/prisma.service.js';
import type { GateEventType, Prisma } from '../generated/prisma/client.js';
import type { GateTap } from './gate-tap.js';

export type GateEventClaim =
  | { isNew: true; id: number }
  | { isNew: false; response: Prisma.JsonValue };

export interface GateEventRef extends GateTap {
  gateId: string;
  type: GateEventType;
  occurredAt: Date;
}

/** Makes gate events safe to repeat: each event_id is processed once and its answer is kept. */
@Injectable()
export class GateEventsService {
  constructor(private readonly clock: Clock) {}

  /**
   * Records the event, or returns the stored answer if it was processed before.
   *
   * If the same event arrives twice at once, the second INSERT waits on the unique index
   * until the first transaction ends, then finds the finished row.
   */
  async claim(tx: Tx, event: GateEventRef): Promise<GateEventClaim> {
    const inserted = await tx.$queryRaw<{ id: number }[]>`
      INSERT INTO gate_events (event_id, gate_id, type, card_uid, occurred_at, received_at)
      VALUES (${event.eventId}::uuid, ${event.gateId}, ${event.type}::gate_event_type,
              ${event.cardUid}, ${event.occurredAt}, ${this.clock.now()})
      ON CONFLICT (event_id) DO NOTHING
      RETURNING id`;
    if (inserted[0]) return { isNew: true, id: inserted[0].id };

    const stored = await tx.gateEvent.findUniqueOrThrow({ where: { eventId: event.eventId } });
    if (stored.gateId !== event.gateId || stored.type !== event.type || stored.cardUid !== event.cardUid) {
      throw new ConflictException('This event_id was already used for a different tap');
    }
    return { isNew: false, response: stored.response };
  }

  /**
   * True if this card was already handled at this gate less than `windowSeconds` before or after.
   *
   * Compares tap times, not arrival times: taps stored offline arrive together but happened
   * apart. Ignored taps do not count, so a card left on the reader cannot extend the window.
   */
  async isDuplicateTap(tx: Tx, id: number, event: GateEventRef, windowSeconds: number): Promise<boolean> {
    const earlier = await tx.gateEvent.findFirst({
      where: {
        id: { not: id },
        cardUid: event.cardUid,
        gateId: event.gateId,
        type: event.type,
        outcome: { not: 'ignored' },
        occurredAt: {
          gt: addSeconds(event.occurredAt, -windowSeconds),
          lt: addSeconds(event.occurredAt, windowSeconds),
        },
      },
      select: { id: true },
    });
    return earlier !== null;
  }

  /**
   * True if a stored tap is sent after the student has already tapped again somewhere else.
   *
   * Each gate sends its own stored taps in order, but two gates can come back online at
   * different times. Without this check, an exit from 10:45 that arrives at 11:10 would end
   * the session of a student who came back at 11:00.
   *
   * Only stored taps are checked. A live tap always counts, even if the gate's clock is wrong.
   */
  async isOutdated(tx: Tx, event: GateEventRef, studentId: string): Promise<boolean> {
    if (!event.offline) return false;
    const later = await tx.gateEvent.findFirst({
      where: {
        studentId,
        occurredAt: { gt: event.occurredAt },
        outcome: { notIn: ['ignored', 'rejected', 'outdated'] },
      },
      select: { id: true },
    });
    return later !== null;
  }

  async complete(
    tx: Tx,
    id: number,
    result: { studentId: string | null; outcome: string; response: Prisma.InputJsonValue },
  ): Promise<void> {
    await tx.gateEvent.update({ where: { id }, data: result });
  }
}
