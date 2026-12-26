import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { LIBRARY_LAYOUT } from './seats.js';

/** The card UID of demo student n. Predictable, so the simulator can tap without a database. */
export function demoCardUid(n: number): string {
  return `04${n.toString(16).toUpperCase().padStart(12, '0')}`;
}

export function demoStudentNo(n: number): string {
  return `S${String(n).padStart(5, '0')}`;
}

/** Of every ten students: four have no preference, two want a level, one a zone, three want both. */
function demoPreferences(n: number): { preferredLevel: number | null; preferredZone: string | null } {
  const { levels, zones } = LIBRARY_LAYOUT;
  const level = levels[n % levels.length]!;
  const zone = zones[n % zones.length]!;
  const kind = n % 10;
  if (kind < 4) return { preferredLevel: null, preferredZone: null };
  if (kind < 6) return { preferredLevel: level, preferredZone: null };
  if (kind < 7) return { preferredLevel: null, preferredZone: zone };
  return { preferredLevel: level, preferredZone: zone };
}

/** Adds demo students 1..count, each with one card. Safe to run again. */
export async function seedStudents(prisma: PrismaClient, count: number): Promise<number> {
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const created = await prisma.student.createMany({
    data: numbers.map((n) => ({ studentNo: demoStudentNo(n), name: `Student ${n}`, ...demoPreferences(n) })),
    skipDuplicates: true,
  });

  const students = await prisma.student.findMany({
    where: { studentNo: { gte: demoStudentNo(1), lte: demoStudentNo(count) } },
    select: { id: true, studentNo: true },
  });
  await prisma.card.createMany({
    data: students.map(({ id, studentNo }) => ({ studentId: id, uid: demoCardUid(Number(studentNo.slice(1))) })),
    skipDuplicates: true,
  });
  return created.count;
}
