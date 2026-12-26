import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WaitlistService } from '../src/waitlist/waitlist.service.js';
import { seatOf, TestLibrary } from './support/library.js';
import { all } from './support/rush.js';

const SEATS = 20;

describe('waitlist offers', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await TestLibrary.open({
      layout: { levels: [1], zones: ['A'], seatsPerZone: SEATS },
      students: SEATS * 3,
      apis: 2,
    });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  /** Leaves one seat, L1-A-001. Student 1 sits in it, and the others wait in order. */
  async function fullLibraryWith(...waiting: number[]): Promise<void> {
    await library.setSeats({ number: { gt: 1 } }, 'blocked');
    await library.tap(1);
    for (const n of waiting) await library.tap(n);
  }

  it('holds a freed seat for the first waiting student, who claims it by tapping', async () => {
    await fullLibraryWith(2, 3);
    await library.tap(1, { type: 'exit' });
    expect(await library.statusOf('L1-A-001')).toBe('held');

    library.clock.advanceMinutes(9);
    expect((await library.tap(3)).outcome).toBe('already_waiting');
    expect(await library.tap(2, { gate: 'SOFA-1' })).toMatchObject({
      outcome: 'claimed',
      openGate: true,
      session: { seat: { code: 'L1-A-001' }, startedAt: '2026-03-02T09:09:00.000Z' },
    });
    expect(await library.statusOf('L1-A-001')).toBe('occupied');
  });

  it('gives a student the seat that becomes free just as they join the empty queue', async () => {
    await fullLibraryWith();
    const answer = await library.atTheSameMoment({
      lock: (tx) => library.service(WaitlistService).lock(tx),
      start: () => library.tap(2), // has found no seat, and waits for its turn to join the queue
      meanwhile: (tx) => tx.seat.update({ where: { code: 'L1-A-002' }, data: { status: 'available' } }),
    });
    expect(seatOf(answer)).toBe('L1-A-002');
  });

  it('lets the student claim from the app, once', async () => {
    await fullLibraryWith(2);
    await library.tap(1, { type: 'exit' });
    const token = await library.signIn(2);
    expect(await library.get('/waitlist/me', token)).toMatchObject({
      status: 'offered',
      seat: { code: 'L1-A-001' },
      expiresAt: '2026-03-02T09:10:00.000Z',
    });

    const claims = await Promise.all([1, 2, 3].map(() => library.request('POST', '/me/claim', { token })));
    expect(claims.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await library.get('/waitlist/me', token)).toEqual({ status: 'none' });
    expect(await library.get('/me/session', token)).toMatchObject({ session: { seat: { code: 'L1-A-001' } } });
  });

  it('offers the seat to the next student after 10 minutes, then makes it available', async () => {
    await fullLibraryWith(2, 3);
    await library.tap(1, { type: 'exit' });

    library.clock.advanceMinutes(10);
    await library.runJob();
    expect(await library.get('/waitlist/calls')).toEqual([
      { student: '0003', seat: 'L1-A-001', level: 1, expiresAt: '2026-03-02T09:20:00.000Z' },
    ]);

    library.clock.advanceMinutes(10);
    await library.runJob();
    expect(await library.statusOf('L1-A-001')).toBe('available');
    expect(await library.prisma.waitlistEntry.count({ where: { status: 'expired' } })).toBe(2);
  });

  it('refuses a late claim even before the job has run, and passes the seat on', async () => {
    await fullLibraryWith(2, 3);
    await library.tap(1, { type: 'exit' });
    library.clock.advanceMinutes(10);

    const late = await library.request('POST', '/me/claim', { token: await library.signIn(2) });
    expect(late.status).toBe(409);
    expect(await library.get('/waitlist/me', await library.signIn(3))).toMatchObject({ status: 'offered' });
  });

  it('sends a student who tapped too late to the end of the queue', async () => {
    await fullLibraryWith(2, 3);
    await library.tap(1, { type: 'exit' });
    library.clock.advanceMinutes(10);
    expect(await library.tap(2)).toMatchObject({ outcome: 'waitlisted', waitlist: { position: 1 } });
    expect(await library.tap(3)).toMatchObject({ outcome: 'claimed' });
  });

  it('passes the seat on at once when the student it was offered to leaves', async () => {
    await fullLibraryWith(2, 3);
    await library.tap(1, { type: 'exit' });
    expect(await library.tap(2, { type: 'exit' })).toMatchObject({ outcome: 'left_waitlist', openGate: true });
    expect(await library.tap(3, { gate: 'ENTRY-2' })).toMatchObject({ outcome: 'claimed' });
  });

  it('offers a break seat that was not returned to', async () => {
    await fullLibraryWith(2);
    await library.tap(1, { type: 'break' });
    library.clock.advanceMinutes(20);
    await library.runJob();
    expect(await library.tap(2)).toMatchObject({ outcome: 'claimed' });
  });

  it('matches seats that became available outside the normal flow', async () => {
    await fullLibraryWith(2, 3);
    await library.setSeats({ number: { gt: 18 } }, 'available');
    await library.runJob();
    expect((await library.get<unknown[]>('/waitlist/calls')).length).toBe(2);
  });

  it('gives each waiting student one seat when everyone leaves while newcomers arrive', async () => {
    const range = (from: number) => Array.from({ length: SEATS }, (_, i) => from + i);
    const [seated, waiting, newcomers] = [range(1), range(SEATS + 1), range(2 * SEATS + 1)];
    await all(seated.map((n) => library.tap(n, { api: n })));
    for (const n of waiting) await library.tap(n);

    const mixed = [...seated.map((n) => ({ n, type: 'exit' as const })), ...newcomers.map((n) => ({ n, type: 'entry' as const }))];
    const responses = await all(mixed.map(({ n, type }) => library.tap(n, { type, api: n })));

    // Everyone who was waiting has an offer. No newcomer got ahead of them.
    expect(responses.filter((r) => r.outcome === 'waitlisted')).toHaveLength(SEATS);
    const offers = await library.prisma.waitlistEntry.findMany({
      where: { status: 'offered' },
      include: { student: true },
      orderBy: { id: 'asc' },
    });
    expect(offers.map((o) => Number(o.student.studentNo.slice(1)))).toEqual(waiting);
    expect(new Set(offers.map((o) => o.offeredSeatId)).size).toBe(SEATS);

    const claims = await all(waiting.map((n) => library.tap(n, { api: n, gate: 'SOFA-1' })));
    expect(new Set(claims.map(seatOf)).size).toBe(SEATS);
    expect(claims.every((r) => r.outcome === 'claimed')).toBe(true);
  });
});
