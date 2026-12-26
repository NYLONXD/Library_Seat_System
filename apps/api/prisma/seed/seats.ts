import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { formatSeatCode } from '../../src/seats/seat-code.js';

export const LIBRARY_LAYOUT = {
  levels: [1, 2, 3, 4],
  zones: ['A', 'B', 'C', 'D', 'E'],
  seatsPerZone: 150,
};

export type Layout = typeof LIBRARY_LAYOUT;

/** Adds any missing seats. Existing seats keep their status, so it is safe to run again. */
export async function seedSeats(prisma: PrismaClient, layout: Layout = LIBRARY_LAYOUT): Promise<number> {
  const seats = layout.levels.flatMap((level) =>
    layout.zones.flatMap((zone) =>
      Array.from({ length: layout.seatsPerZone }, (_, i) => ({
        code: formatSeatCode(level, zone, i + 1),
        level,
        zone,
        number: i + 1,
      })),
    ),
  );
  const { count } = await prisma.seat.createMany({ data: seats, skipDuplicates: true });
  return count;
}
