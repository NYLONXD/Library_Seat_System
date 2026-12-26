import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { PrismaService, type Tx } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { SettingsService } from '../settings/settings.service.js';
import { type CardHolder, StudentsService } from '../students/students.service.js';
import { type GateEventRef, GateEventsService } from './gate-events.service.js';
import type { GateTap } from './gate-tap.js';
import type { TapHandler } from './tap-handler.js';
import { type TapDecision, type TapResponse, toTapResponse } from './tap-result.js';

/**
 * Runs a tap in one transaction: the event, the seat, the session and the audit rows are
 * all saved, or none are and the gate can safely send the event again.
 */
@Injectable()
export class TapProcessor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly gateEvents: GateEventsService,
    private readonly students: StudentsService,
    private readonly settings: SettingsService,
  ) {}

  async process(handler: TapHandler, gateId: string, tap: GateTap): Promise<TapResponse> {
    const event: GateEventRef = {
      ...tap,
      gateId,
      type: handler.type,
      occurredAt: tap.occurredAt ?? this.clock.now(),
    };

    return this.prisma.$transaction(async (tx) => {
      const claim = await this.gateEvents.claim(tx, event);
      if (!claim.isNew) return { ...(claim.response as unknown as TapResponse), replayed: true };

      const holder = await this.students.lockByCard(tx, event.cardUid);
      const decision =
        (holder && (await this.skip(tx, claim.id, event, holder))) ??
        (await handler.decide({ tx, holder, actor: { type: 'gate', id: gateId } }));

      const response = toTapResponse(event.eventId, decision);
      await this.gateEvents.complete(tx, claim.id, {
        studentId: holder?.studentId ?? null,
        outcome: decision.outcome,
        response: response as unknown as Prisma.InputJsonObject,
      });
      return response;
    });
  }

  /** The answer for a tap that must not change anything, or null if it should be handled. */
  private async skip(tx: Tx, id: number, event: GateEventRef, holder: CardHolder): Promise<TapDecision | null> {
    const { duplicateTapSeconds } = await this.settings.load(tx);
    if (await this.gateEvents.isDuplicateTap(tx, id, event, duplicateTapSeconds)) return { outcome: 'ignored' };
    if (await this.gateEvents.isOutdated(tx, event, holder.studentId)) return { outcome: 'outdated' };
    return null;
  }
}
