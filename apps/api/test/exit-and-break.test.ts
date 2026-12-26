import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { demoCardUid, demoStudentNo } from '../prisma/seed/students.js';
import { seatOf, TestLibrary } from './support/library.js';

describe('exit and break', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 3 }, students: 5 });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  const endReason = async () => (await library.prisma.session.findFirstOrThrow({ orderBy: { startedAt: 'asc' } })).endReason;

  describe('exit', () => {
    it('ends the session and frees the seat', async () => {
      const code = seatOf(await library.tap(1));
      expect(await library.tap(1, { type: 'exit' })).toMatchObject({ outcome: 'exited', openGate: true });
      expect(await library.statusOf(code)).toBe('available');
      expect(await endReason()).toBe('exit_tap');
    });

    it('opens for a blocked card, an unknown card and a student without a seat', async () => {
      await library.prisma.card.update({ where: { uid: demoCardUid(2) }, data: { status: 'blocked' } });
      for (const response of [
        await library.tap(1, { type: 'exit' }),
        await library.tap(2, { type: 'exit' }),
        await library.tap(0, { type: 'exit', card: 'DEADBEEF' }),
      ]) {
        expect(response).toMatchObject({ outcome: 'nothing_to_end', openGate: true });
      }
    });

    it('does not end a new session when an old exit is replayed', async () => {
      await library.tap(1);
      const exit = { type: 'exit', eventId: randomUUID(), occurredAt: library.clock.now() } as const;
      await library.tap(1, exit);
      library.clock.advanceMinutes(5);
      await library.tap(1);

      expect(await library.tap(1, exit)).toMatchObject({ outcome: 'exited', replayed: true });
      expect(await library.prisma.session.count({ where: { endedAt: null } })).toBe(1);
    });
  });

  describe('break', () => {
    it('keeps the seat of a student who comes back just as the background job runs', async () => {
      const code = seatOf(await library.tap(1));
      await library.tap(1, { type: 'break' });
      library.clock.advanceMinutes(20);
      await library.atTheSameMoment({
        lock: (tx) => tx.$executeRaw`SELECT 1 FROM students WHERE student_no = ${demoStudentNo(1)} FOR UPDATE`,
        start: () => library.runJob(), // has found the late break, and waits for the student's row
        meanwhile: async (tx) => {
          await tx.session.updateMany({ data: { status: 'active', breakEndsAt: null } });
          await tx.seat.update({ where: { code }, data: { status: 'occupied' } });
        },
      });
      expect(await library.prisma.session.count({ where: { endedAt: null } })).toBe(1);
      expect(await library.statusOf(code)).toBe('occupied');
    });

    it('holds the seat for 20 minutes and gives the same seat back', async () => {
      const code = seatOf(await library.tap(1));
      expect(await library.tap(1, { type: 'break' })).toMatchObject({
        outcome: 'break_started',
        openGate: true,
        session: { breakEndsAt: '2026-03-02T09:20:00.000Z' },
      });
      expect(await library.statusOf(code)).toBe('held');

      library.clock.advanceMinutes(19);
      await library.runJob();
      const back = await library.tap(1);
      expect(back).toMatchObject({ outcome: 'resumed', session: { expectedEndAt: '2026-03-02T13:00:00.000Z' } });
      expect(seatOf(back)).toBe(code);
      expect(await library.statusOf(code)).toBe('occupied');
    });

    it('releases the seat when the background job finds the break has run out', async () => {
      const code = seatOf(await library.tap(1));
      await library.tap(1, { type: 'break' });
      library.clock.advanceMinutes(20);
      await library.runJob();
      expect(await library.statusOf(code)).toBe('available');
      expect(await endReason()).toBe('break_expired');
    });

    it('starts a new session if the student is late, even before the job has run', async () => {
      await library.tap(1);
      await library.tap(1, { type: 'break' });
      library.clock.advanceMinutes(21);
      expect(await library.tap(1)).toMatchObject({
        outcome: 'allocated',
        session: { startedAt: '2026-03-02T09:21:00.000Z' },
      });
      expect(await endReason()).toBe('break_expired');
    });

    it('keeps the seat if an exit tap follows the break, and does not restart the 20 minutes', async () => {
      await library.tap(1);
      await library.tap(1, { type: 'break' });
      library.clock.advanceMinutes(1);
      const same = { outcome: 'already_on_break', openGate: true, session: { breakEndsAt: '2026-03-02T09:20:00.000Z' } };
      expect(await library.tap(1, { type: 'exit' })).toMatchObject(same);
      expect(await library.tap(1, { type: 'break' })).toMatchObject(same);
    });

    it('processes a replayed break once', async () => {
      await library.tap(1);
      const event = { type: 'break', eventId: randomUUID(), occurredAt: library.clock.now() } as const;
      await library.tap(1, event);
      library.clock.advanceMinutes(5);
      await library.tap(1);
      expect(await library.tap(1, event)).toMatchObject({ outcome: 'break_started', replayed: true });
      expect((await library.prisma.session.findFirstOrThrow()).status).toBe('active');
    });

    it('uses the break length an admin has set', async () => {
      await library.prisma.setting.create({ data: { key: 'breakMinutes', value: 45 } });
      await library.tap(1);
      expect(await library.tap(1, { type: 'break' })).toMatchObject({
        session: { breakEndsAt: '2026-03-02T09:45:00.000Z' },
      });
    });
  });

  it('gives one result when a late student taps in at the moment the job releases the seat', async () => {
    await library.tap(1);
    await library.tap(1, { type: 'break' });
    library.clock.advanceMinutes(20);
    const [back] = await Promise.all([library.tap(1), library.runJob(), library.runJob()]);
    expect(back.outcome).toBe('allocated');
    expect(await library.prisma.session.count({ where: { endedAt: null } })).toBe(1);
    expect(await library.prisma.seat.count({ where: { status: 'occupied' } })).toBe(1);
  });
});
