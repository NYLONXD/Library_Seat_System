import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TestLibrary } from './support/library.js';

/** 3 seats, taken at 2:30, 2:40 and 2:50 PM, so they are expected back at 6:30, 6:40 and 6:50 PM. */
describe('waitlist ETA', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 3 }, students: 10 });
  });
  afterAll(() => library.close());
  beforeEach(async () => {
    await library.reset();
    for (const n of [1, 2, 3]) {
      await library.tap(n);
      library.clock.advanceMinutes(10);
    }
  });

  async function labels(...students: number[]): Promise<string[]> {
    const places = [];
    for (const n of students) places.push(await library.get('/waitlist/me', await library.signIn(n)));
    return places.map((place) => place.label ?? place.status);
  }
  const wait = async (...students: number[]) => {
    for (const n of students) await library.tap(n);
  };

  it('gives position k the k-th earliest expected end time', async () => {
    expect(await library.tap(4)).toMatchObject({
      waitlist: { position: 1, expectedAt: '2026-03-02T13:00:00.000Z', label: 'expected around 6:30 PM' },
    });
    await wait(5, 6);
    expect(await labels(4, 5, 6)).toEqual([
      'expected around 6:30 PM',
      'expected around 6:40 PM',
      'expected around 6:50 PM',
    ]);
  });

  it('gives no time when more students wait than seats will free up today', async () => {
    await wait(4, 5, 6, 7);
    expect(await labels(7)).toEqual(['no seat expected before closing time']);
  });

  it('does not count a seat that is already promised to someone else', async () => {
    await wait(4, 5, 6);
    await library.tap(3, { type: 'exit' }); // its seat is now held for student 4
    expect(await labels(4, 5, 6)).toEqual(['offered', 'expected around 6:30 PM', 'expected around 6:40 PM']);
  });

  it('counts the session of a student who claimed a seat', async () => {
    await wait(4, 5, 6, 7);
    await library.tap(1, { type: 'exit' });
    library.clock.advanceMinutes(5); // 3:05 PM
    await library.tap(4); // claims, so that seat is expected back at 7:05 PM
    expect(await labels(5, 6, 7)).toEqual([
      'expected around 6:40 PM',
      'expected around 6:50 PM',
      'expected around 7:05 PM',
    ]);
  });

  it('moves everyone back when a session overstays, and never shows a time in the past', async () => {
    await wait(4, 5);
    library.clock.advanceMinutes(215); // 6:35 PM: student 1 should have left at 6:30
    expect(await labels(4, 5)).toEqual(['expected around 6:40 PM', 'expected around 6:50 PM']);

    library.clock.advanceMinutes(20); // 6:55 PM: all three have overstayed
    expect(await labels(4)).toEqual(['no seat expected before closing time']);
  });

  it('gives no time for a session that lasts until closing', async () => {
    await library.reset();
    library.clock.set('2026-03-02T11:30:00Z'); // 5 PM: four hours would end after closing
    await wait(1, 2, 3, 4);
    expect(await labels(4)).toEqual(['no seat expected before closing time']);
  });

  it('follows an extension', async () => {
    const extended = await library.request('POST', '/me/extend', { token: await library.signIn(1) });
    expect(await extended.json()).toMatchObject({ expectedEndAt: '2026-03-02T14:00:00.000Z' });
    await wait(4, 5, 6);
    expect(await labels(4, 5, 6)).toEqual([
      'expected around 6:40 PM',
      'expected around 6:50 PM',
      'expected around 7:30 PM',
    ]);
  });
});
