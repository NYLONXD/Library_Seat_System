import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/prisma.service.js';
import type { CardStatus } from '../generated/prisma/client.js';
import type { SeatPreferences } from '../seats/strategies/seat-strategy.js';

export interface CardHolder extends SeatPreferences {
  studentId: string;
  cardStatus: CardStatus;
}

/**
 * Anything that changes a student's session or waitlist entry locks the student first.
 * Two actions for one student (two taps, or a tap and the background job) then run one
 * after the other, and what the second one reads is up to date.
 */
@Injectable()
export class StudentsService {
  async lock(tx: Tx, studentId: string): Promise<void> {
    await tx.$executeRaw`SELECT 1 FROM students WHERE id = ${studentId}::uuid FOR UPDATE`;
  }

  /** Finds the student who owns a card and locks them, in one query because every tap needs both. */
  async lockByCard(tx: Tx, cardUid: string): Promise<CardHolder | null> {
    const rows = await tx.$queryRaw<CardHolder[]>`
      SELECT s.id AS "studentId", c.status::text AS "cardStatus",
             s.preferred_level AS "preferredLevel", s.preferred_zone::text AS "preferredZone"
      FROM cards c
      JOIN students s ON s.id = c.student_id
      WHERE c.uid = ${cardUid}
      FOR UPDATE OF s`;
    return rows[0] ?? null;
  }
}
