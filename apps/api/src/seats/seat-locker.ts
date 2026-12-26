import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

export interface SeatRef {
  id: number;
  code: string;
  level: number;
  zone: string;
  number: number;
}

/** Selects exactly the fields of SeatRef. */
export const seatRefFields = { id: true, code: true, level: true, zone: true, number: true } as const;

export interface SeatFilter {
  level?: number | null;
  zone?: string | null;
}

@Injectable()
export class SeatLocker {
  /**
   * Locks one available seat in the zone with the most available seats, or returns null.
   *
   * SKIP LOCKED makes simultaneous taps pass over each other's seats instead of queueing
   * for the same one. After locking, PostgreSQL checks `status` again on the newest row
   * version, so a seat taken a moment earlier is skipped too.
   *
   * The row stays locked until the caller's transaction ends.
   */
  async lockInEmptiestZone(tx: Tx, filter: SeatFilter = {}): Promise<SeatRef | null> {
    const level = filter.level == null ? Prisma.empty : Prisma.sql`AND s.level = ${filter.level}`;
    const zone = filter.zone == null ? Prisma.empty : Prisma.sql`AND s.zone = ${filter.zone}`;

    const rows = await tx.$queryRaw<SeatRef[]>`
      WITH zone_space AS (
        SELECT level, zone, count(*) AS free
        FROM seats
        WHERE status = 'available'
        GROUP BY level, zone
      )
      SELECT s.id, s.code, s.level, s.zone, s.number
      FROM seats s
      JOIN zone_space z ON z.level = s.level AND z.zone = s.zone
      WHERE s.status = 'available' ${level} ${zone}
      ORDER BY z.free DESC, s.level, s.zone, s.number
      LIMIT 1
      FOR UPDATE OF s SKIP LOCKED`;
    return rows[0] ?? null;
  }
}
