import type { PrismaClient } from '../src/generated/prisma/client.js';
import { settingsSchema } from '../src/settings/settings.schema.js';

/** Empties the library: ends nothing properly, just deletes. Only for demo data. */
export async function reset(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.$executeRaw`TRUNCATE sessions, waitlist, gate_events, audit_log RESTART IDENTITY`,
    prisma.seat.updateMany({ where: { status: { not: 'available' } }, data: { status: 'available' } }),
  ]);
}

/** Blocks all but `free` seats, spread evenly over the zones. */
export async function leaveFree(prisma: PrismaClient, free: number): Promise<void> {
  await prisma.$executeRaw`
    UPDATE seats SET status = 'blocked'
    WHERE id NOT IN (SELECT id FROM seats ORDER BY number, level, zone LIMIT ${free})`;
}

/** Keeps the library open all day, so that it can be tried out in the evening. */
export async function openAllDay(prisma: PrismaClient): Promise<void> {
  const hours = { opensAt: '00:00', closesAt: '23:59', examClosesAt: '23:59' };
  for (const [key, value] of Object.entries(hours)) {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}

/** Puts every setting back to its default. */
export async function defaultSettings(prisma: PrismaClient): Promise<void> {
  await prisma.setting.deleteMany({ where: { key: { in: Object.keys(settingsSchema.shape) } } });
}
