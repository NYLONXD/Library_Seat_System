import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import type { Tx } from '../database/prisma.service.js';
import type { ActorType, Prisma } from '../generated/prisma/client.js';

export interface Actor {
  type: ActorType;
  id?: string;
}

/** The background job, or any change no person asked for. */
export const SYSTEM: Actor = { type: 'system' };

export type AuditAction =
  | 'session.started'
  | 'session.break_started'
  | 'session.resumed'
  | 'session.extended'
  | 'session.overstayed'
  | 'session.ended'
  | 'waitlist.joined'
  | 'waitlist.offered'
  | 'waitlist.claimed'
  | 'waitlist.offer_expired'
  | 'waitlist.left'
  | 'seat.blocked'
  | 'seat.unblocked'
  | 'settings.changed'
  | 'library.closed';

export interface AuditEntry {
  action: AuditAction;
  actor: Actor;
  entityType: 'session' | 'waitlist' | 'seat' | 'settings' | 'library';
  entityId: string | number;
  details?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  constructor(private readonly clock: Clock) {}

  /** Takes the caller's transaction, so a change and its audit row are saved together or not at all. */
  async record(tx: Tx, ...entries: AuditEntry[]): Promise<void> {
    await tx.auditLog.createMany({
      data: entries.map((entry) => ({
        action: entry.action,
        actorType: entry.actor.type,
        actorId: entry.actor.id,
        entityType: entry.entityType,
        entityId: String(entry.entityId),
        details: entry.details,
        createdAt: this.clock.now(),
      })),
    });
  }
}
