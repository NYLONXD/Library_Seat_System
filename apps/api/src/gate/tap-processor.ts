import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { SettingsService } from '../settings/settings.service.js';
import { StudentsService } from '../students/students.service.js';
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
    private readonly gateEvents: GateEventsService,
    private readonly students: StudentsService,
    private readonly settings: SettingsService,
  ) {}

  async process(handler: TapHandler, gateId: string, tap: GateTap): Promise<TapResponse> {
    const event: GateEventRef = { ...tap, gateId, type: handler.type };

    return this.prisma.$transaction(async (tx) => {
      const claim = await this.gateEvents.claim(tx, event);
      if (!claim.isNew) return { ...(claim.response as unknown as TapResponse), replayed: true };

      const holder = await this.students.lockByCard(tx, event.cardUid);
      const { duplicateTapSeconds } = await this.settings.load(tx);
      const isDuplicate = holder && (await this.gateEvents.isDuplicateTap(tx, claim.id, event, duplicateTapSeconds));

      const decision: TapDecision = isDuplicate
        ? { outcome: 'ignored' }
        : await handler.decide({ tx, holder, actor: { type: 'gate', id: gateId } });

      const response = toTapResponse(event.eventId, decision);
      await this.gateEvents.complete(tx, claim.id, {
        studentId: holder?.studentId ?? null,
        outcome: decision.outcome,
        response: response as unknown as Prisma.InputJsonObject,
      });
      return response;
    });
  }
}
