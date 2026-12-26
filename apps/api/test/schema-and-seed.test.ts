import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIBRARY_LAYOUT, seedSeats } from '../prisma/seed/seats.js';
import { seedStudents } from '../prisma/seed/students.js';
import { TestLibrary } from './support/library.js';

describe('schema and seed', () => {
  let library: TestLibrary;

  beforeAll(async () => {
    library = await TestLibrary.open({ layout: LIBRARY_LAYOUT, students: 2 });
  });
  afterAll(() => library.close());

  describe('database constraints', () => {
    beforeEach(() => library.reset());

    const startedAt = new Date('2026-03-02T09:00:00Z');
    const expectedEndAt = new Date('2026-03-02T13:00:00Z');

    async function fixtures() {
      const [ann, bob] = await library.prisma.student.findMany({ take: 2, orderBy: { studentNo: 'asc' } });
      const [one, two] = await library.prisma.seat.findMany({ take: 2, orderBy: { id: 'asc' } });
      return { ann: ann!.id, bob: bob!.id, one: one!.id, two: two!.id };
    }
    const open = (studentId: string, seatId: number) =>
      library.prisma.session.create({ data: { studentId, seatId, startedAt, expectedEndAt } });

    it('allows one open session per student and per seat, and a new one after it ends', async () => {
      const { ann, bob, one, two } = await fixtures();
      const first = await open(ann, one);
      await expect(open(ann, two)).rejects.toThrow(/Unique constraint/);
      await expect(open(bob, one)).rejects.toThrow(/Unique constraint/);

      await library.prisma.session.update({
        where: { id: first.id },
        data: { status: 'on_break', breakEndsAt: expectedEndAt },
      });
      await expect(open(bob, one)).rejects.toThrow(/Unique constraint/);

      await library.prisma.session.update({
        where: { id: first.id },
        data: { status: 'ended', endedAt: expectedEndAt, endReason: 'exit_tap' },
      });
      await expect(open(ann, one)).resolves.toBeDefined();
    });

    it('allows one open waitlist entry per student and one offer per seat', async () => {
      const { ann, bob, one } = await fixtures();
      const offer = { status: 'offered', offeredSeatId: one, offerExpiresAt: expectedEndAt } as const;
      const join = (studentId: string, data = {}) =>
        library.prisma.waitlistEntry.create({ data: { studentId, joinedAt: startedAt, ...data } });

      await join(ann, offer);
      await expect(join(ann)).rejects.toThrow(/Unique constraint/);
      await expect(join(bob, offer)).rejects.toThrow(/Unique constraint/);
    });

    it('refuses rows whose columns contradict each other', async () => {
      const { ann, one } = await fixtures();
      const base = { studentId: ann, seatId: one, startedAt, expectedEndAt };
      const { session, seat } = library.prisma;
      await expect(session.create({ data: { ...base, status: 'ended' } })).rejects.toThrow();
      await expect(session.create({ data: { ...base, status: 'on_break' } })).rejects.toThrow();
      await expect(session.create({ data: { ...base, expectedEndAt: startedAt } })).rejects.toThrow();
      await expect(seat.update({ where: { id: one }, data: { code: 'L9-Z-999' } })).rejects.toThrow();
    });
  });

  describe('seed', () => {
    it('creates 3,000 seats: 4 levels, 5 zones each, 150 seats per zone', async () => {
      const zones = await library.prisma.seat.groupBy({ by: ['level', 'zone'], _count: true });
      expect(zones).toHaveLength(20);
      expect(zones.every((zone) => zone._count === 150)).toBe(true);
      expect(await library.prisma.seat.findUnique({ where: { code: 'L2-C-047' } })).toMatchObject({
        level: 2,
        zone: 'C',
        number: 47,
      });
    });

    it('creates 5,000 students with a card each, and changes nothing when run again', async () => {
      const { prisma } = library;
      await prisma.seat.update({ where: { code: 'L1-A-001' }, data: { status: 'blocked' } });

      await seedStudents(prisma, 5_000);
      expect(await prisma.student.count()).toBe(5_000);
      expect(await prisma.student.count({ where: { cards: { some: {} } } })).toBe(5_000);

      expect(await seedStudents(prisma, 5_000)).toBe(0);
      expect(await seedSeats(prisma)).toBe(0);
      expect(await prisma.card.count()).toBe(5_000);
      expect(await prisma.seat.findUnique({ where: { code: 'L1-A-001' } })).toMatchObject({ status: 'blocked' });
    });
  });
});
