import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TestLibrary } from './support/library.js';

/** All times are in India, which is 5:30 ahead of UTC. */
const at = (time: string, date = '2026-03-02') => new Date(`${date}T${time}:00+05:30`);

describe('overstays and opening hours', () => {
  let library: TestLibrary;
  let staff: string;
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 2 }, students: 6 });
    staff = await library.signIn('staff');
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  const examsOn = (from: string, to = from) =>
    library.prisma.setting.create({ data: { key: 'examPeriods', value: [{ from, to }] } });
  const openSessions = () => library.prisma.session.count({ where: { endedAt: null } });

  describe('overstay', () => {
    beforeEach(async () => {
      for (const n of [1, 2, 3]) await library.tap(n); // two seats, so student 3 waits
      library.clock.advanceMinutes(240);
      await library.runJob();
    });

    it('is flagged to staff once and the seat is not given to anyone else', async () => {
      const { overstayed } = await library.get('/admin/attention', staff);
      expect(overstayed.map((s: any) => s.student.studentNo)).toEqual(['S00001', 'S00002']);
      expect(await library.prisma.auditLog.count({ where: { action: 'session.overstayed' } })).toBe(2);

      await library.runJob();
      expect(await library.prisma.auditLog.count({ where: { action: 'session.overstayed' } })).toBe(2);
      expect(await library.prisma.seat.count({ where: { status: 'occupied' } })).toBe(2);
      expect((await library.tap(3)).outcome).toBe('already_waiting');
    });

    it('ends with an exit tap, and only then is the seat offered', async () => {
      await library.tap(1, { type: 'exit' });
      expect((await library.tap(3)).outcome).toBe('claimed');
    });

    it('ends when staff release the session', async () => {
      const [session] = (await library.get('/admin/attention', staff)).overstayed;
      const release = () => library.request('POST', `/admin/sessions/${session.id}/release`, { token: staff });
      expect((await release()).status).toBe(204);
      expect((await release()).status).toBe(409);
      expect((await library.tap(3)).outcome).toBe('claimed');
      expect(await library.prisma.auditLog.findFirst({ where: { action: 'session.ended' } })).toMatchObject({
        actorType: 'staff',
        actorId: 'staff',
        details: { reason: 'staff_release' },
      });
    });
  });

  describe('opening hours', () => {
    it.each([
      ['7:59 AM', at('07:59'), 'rejected'],
      ['8:00 AM', at('08:00'), 'allocated'],
      ['7:59 PM', at('19:59'), 'allocated'],
      ['8:00 PM', at('20:00'), 'rejected'],
    ])('at %s an entry is %s', async (_label, time, outcome) => {
      library.clock.set(time);
      expect(await library.tap(1)).toMatchObject({ outcome, openGate: outcome === 'allocated' });
    });

    it('closes at 10 PM on exam days and at 8 PM on the day after', async () => {
      await examsOn('2026-03-01', '2026-03-02');
      library.clock.set(at('21:59'));
      expect(await library.tap(1)).toMatchObject({ outcome: 'allocated', session: { expectedEndAt: at('22:00').toISOString() } });
      library.clock.set(at('20:00', '2026-03-03'));
      expect(await library.tap(2)).toMatchObject({ outcome: 'rejected', reason: 'library_closed' });
    });

    it('expects no session to run past closing time', async () => {
      library.clock.set(at('17:00'));
      expect(await library.tap(1)).toMatchObject({ session: { expectedEndAt: at('20:00').toISOString() } });
    });

    it('ends every session, break and place in the queue at closing time', async () => {
      library.clock.set(at('19:30'));
      for (const n of [1, 2, 3, 4]) await library.tap(n);
      await library.tap(1, { type: 'exit' }); // offered to student 3, while 4 still waits
      await library.tap(2, { type: 'break' });

      library.clock.set(at('19:59'));
      await library.prisma.waitlistEntry.updateMany({
        where: { status: 'offered' },
        data: { offerExpiresAt: at('20:30') },
      });
      await library.prisma.session.updateMany({
        where: { endedAt: null },
        data: { breakEndsAt: at('20:30') },
      });
      await library.runJob();
      expect(await openSessions()).toBe(1);

      library.clock.set(at('20:00'));
      await library.runJob();
      expect(await openSessions()).toBe(0);
      expect(await library.prisma.session.count({ where: { endReason: 'closing_time' } })).toBe(1);
      expect(await library.prisma.waitlistEntry.count({ where: { status: { in: ['waiting', 'offered'] } } })).toBe(0);
      expect(await library.prisma.seat.count({ where: { status: 'available' } })).toBe(2);
      expect((await library.tap(2, { type: 'exit' })).openGate).toBe(true);
    });

    it('keeps sessions going until 10 PM on an exam day', async () => {
      await examsOn('2026-03-02');
      library.clock.set(at('19:00'));
      await library.tap(1);
      library.clock.set(at('20:00'));
      await library.runJob();
      expect(await openSessions()).toBe(1);
      library.clock.set(at('22:00'));
      await library.runJob();
      expect(await openSessions()).toBe(0);
    });

    it('ends last night\'s sessions in the morning if the server was off at closing time', async () => {
      library.clock.set(at('19:00'));
      await library.tap(1);
      library.clock.set(at('08:05', '2026-03-03'));
      await library.tap(2);
      await library.runJob();
      expect(await library.prisma.session.findMany({ where: { endedAt: null } })).toHaveLength(1);
      expect((await library.get('/me/session', await library.signIn(2))).session).not.toBeNull();
    });
  });
});
