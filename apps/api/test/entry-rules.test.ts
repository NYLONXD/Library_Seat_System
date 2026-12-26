import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { demoCardUid } from '../prisma/seed/students.js';
import { seatOf, TestLibrary } from './support/library.js';

describe('entry rules', () => {
  let library: TestLibrary;

  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1, 2], zones: ['A', 'B'], seatsPerZone: 3 }, students: 20 });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  const later = (seconds: number) => new Date(library.clock.now().getTime() + seconds * 1_000);

  describe('choosing a seat', () => {
    it('spreads students over the emptiest zones', async () => {
      const seats = [];
      for (const n of [1, 2, 3, 4, 5]) seats.push(seatOf(await library.tap(n)));
      expect(seats).toEqual(['L1-A-001', 'L1-B-001', 'L2-A-001', 'L2-B-001', 'L1-A-002']);
    });

    it('uses the saved level and zone, then the emptiest zone once those are full', async () => {
      for (const n of [1, 2, 3, 4]) await library.prefer(n, 2, 'B');
      const seats = [];
      for (const n of [1, 2, 3, 4]) seats.push(seatOf(await library.tap(n)));
      expect(seats).toEqual(['L2-B-001', 'L2-B-002', 'L2-B-003', 'L1-A-001']);
    });

    it('uses a saved level alone and picks the emptiest zone on it', async () => {
      await library.setSeats({ level: 2, zone: 'A', number: { gt: 1 } }, 'blocked');
      await library.prefer(1, 2, null);
      expect(seatOf(await library.tap(1))).toBe('L2-B-001');
    });

    it('uses a saved zone letter alone on any level', async () => {
      await library.prefer(1, null, 'B');
      expect(seatOf(await library.tap(1))).toBe('L1-B-001');
    });

    it('never gives out held or blocked seats', async () => {
      await library.setSeats({ level: 1 }, 'held');
      await library.setSeats({ level: 2 }, 'blocked');
      expect((await library.tap(1)).outcome).toBe('waitlisted');
    });
  });

  describe('session length', () => {
    it('lasts 4 hours by default', async () => {
      expect(await library.tap(1)).toMatchObject({
        openGate: true,
        session: { startedAt: '2026-03-02T09:00:00.000Z', expectedEndAt: '2026-03-02T13:00:00.000Z' },
      });
    });

    it('uses the length an admin has set, from the next tap', async () => {
      await library.prisma.setting.create({ data: { key: 'sessionMinutes', value: 90 } });
      expect(await library.tap(1)).toMatchObject({ session: { expectedEndAt: '2026-03-02T10:30:00.000Z' } });
    });
  });

  describe('waitlist', () => {
    beforeEach(() => library.setSeats({}, 'blocked'));

    it('queues students in order, lets them in to wait on the sofas and does not queue anyone twice', async () => {
      expect(await library.tap(1)).toMatchObject({ outcome: 'waitlisted', openGate: true, waitlist: { position: 1 } });
      expect(await library.tap(2)).toMatchObject({ outcome: 'waitlisted', waitlist: { position: 2 } });
      expect(await library.tap(2, { occurredAt: later(60) })).toMatchObject({
        outcome: 'already_waiting',
        openGate: true,
        waitlist: { position: 2 },
      });
    });

    it('does not let a newcomer take a free seat ahead of the queue', async () => {
      await library.tap(1);
      await library.setSeats({ level: 1, zone: 'A' }, 'available');
      expect(await library.tap(2)).toMatchObject({ outcome: 'waitlisted', waitlist: { position: 2 } });
    });
  });

  describe('repeated taps', () => {
    it('returns the first answer when an event is replayed, however late', async () => {
      const eventId = randomUUID();
      const occurredAt = library.clock.now();
      const first = await library.tap(1, { eventId, occurredAt });
      const replay = await library.tap(1, { eventId, occurredAt: later(3_600) });
      expect(replay).toEqual({ ...first, replayed: true });
      expect(await library.prisma.gateEvent.count()).toBe(1);
    });

    it('refuses an event_id that was already used for another card', async () => {
      const eventId = randomUUID();
      await library.tap(1, { eventId });
      await expect(library.tap(2, { eventId })).rejects.toThrow(/^409/);
      expect(await library.prisma.session.count()).toBe(1);
    });

    it('ignores the same card at the same gate within 5 seconds only', async () => {
      const at = (seconds: number, gate = 'ENTRY-1') => library.tap(1, { gate, occurredAt: later(seconds) });
      expect((await at(0)).outcome).toBe('allocated');
      expect(await at(4.9)).toMatchObject({ outcome: 'ignored', openGate: false });
      expect((await at(4.9, 'ENTRY-2')).outcome).toBe('already_seated');
      expect((await at(5)).outcome).toBe('already_seated');
    });

    it('compares tap times, so stored taps replayed together are not mistaken for duplicates', async () => {
      await library.tap(1, { occurredAt: later(-600) });
      expect((await library.tap(1, { occurredAt: later(-300) })).outcome).toBe('already_seated');
    });

    it('shows a seated student the same seat again', async () => {
      const first = await library.tap(1);
      const again = await library.tap(1, { occurredAt: later(60) });
      expect(again).toMatchObject({ outcome: 'already_seated', openGate: true });
      expect(seatOf(again)).toBe(seatOf(first));
    });
  });

  describe('cards, gates and input', () => {
    it('rejects unknown and blocked cards, keeps the gate shut and records the event', async () => {
      await library.prisma.card.update({ where: { uid: demoCardUid(1) }, data: { status: 'blocked' } });
      expect(await library.tap(1)).toMatchObject({ outcome: 'rejected', reason: 'blocked_card', openGate: false });
      expect(await library.tap(0, { card: 'DEADBEEF' })).toMatchObject({ reason: 'unknown_card', openGate: false });
      expect(await library.prisma.gateEvent.count({ where: { outcome: 'rejected' } })).toBe(2);
      expect(await library.prisma.session.count()).toBe(0);
    });

    it('accepts a card UID in any common reader format', async () => {
      const uid = demoCardUid(1).toLowerCase().match(/../g)!.join(':');
      expect((await library.tap(1, { card: uid })).outcome).toBe('allocated');
    });

    it('uses the time of arrival when a gate does not know the time', async () => {
      const body = { eventId: randomUUID(), cardUid: demoCardUid(1) };
      expect((await library.post(body, library.gateHeaders())).status).toBe(200);
      expect((await library.prisma.gateEvent.findFirstOrThrow()).occurredAt).toEqual(library.clock.now());
    });

    it('answers 401 without a valid key for that gate', async () => {
      const body = { eventId: randomUUID(), cardUid: demoCardUid(1), occurredAt: library.clock.now() };
      const wrongGate = { ...library.gateHeaders('ENTRY-1'), 'x-gate-id': 'ENTRY-2' };
      expect((await library.post(body, {})).status).toBe(401);
      expect((await library.post(body, wrongGate)).status).toBe(401);
      expect((await library.post(body, { 'x-gate-id': 'NOPE', 'x-gate-key': 'x' })).status).toBe(401);

      await library.prisma.gateDevice.update({ where: { id: 'ENTRY-2' }, data: { isActive: false } });
      expect((await library.post(body, library.gateHeaders('ENTRY-2'))).status).toBe(401);
      await library.prisma.gateDevice.update({ where: { id: 'ENTRY-2' }, data: { isActive: true } });
      expect(await library.prisma.gateEvent.count()).toBe(0);
    });

    it.each([
      ['a missing event_id', { eventId: undefined }],
      ['an event_id that is not a UUID', { eventId: 'abc' }],
      ['a card UID that is not hex', { cardUid: 'not-a-card' }],
      ['an offline flag that is not true or false', { offline: 'yes' }],
      ['a time without a zone', { occurredAt: '2026-03-02T09:00:00' }],
    ])('answers 400 for %s', async (_name, change) => {
      const body = { eventId: randomUUID(), cardUid: demoCardUid(1), occurredAt: library.clock.now(), ...change };
      expect((await library.post(body, library.gateHeaders())).status).toBe(400);
    });
  });
});
