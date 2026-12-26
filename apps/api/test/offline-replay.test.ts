import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TestLibrary } from './support/library.js';

/** What the server does with taps a gate stored while it had no connection. */
describe('taps sent after an outage', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 5 }, students: 3 });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  const minutesAgo = (minutes: number) => new Date(library.clock.now().getTime() - minutes * 60_000);
  const stored = (minutes: number) => ({ offline: true, occurredAt: minutesAgo(minutes) });
  const openSessions = () => library.prisma.session.count({ where: { endedAt: null } });

  it('are processed in order when one gate sends them', async () => {
    expect((await library.tap(1, stored(60))).outcome).toBe('allocated');
    expect((await library.tap(1, { type: 'break', ...stored(40) })).outcome).toBe('break_started');
    expect((await library.tap(1, stored(30))).outcome).toBe('resumed');
    expect((await library.tap(1, { type: 'exit', ...stored(10) })).outcome).toBe('exited');
    expect(await openSessions()).toBe(0);
  });

  it('do not end the session of a student who has come back since', async () => {
    await library.tap(1);
    library.clock.advanceMinutes(60);
    await library.tap(1, { gate: 'ENTRY-2' }); // left through an offline gate, and is back at a working one
    library.clock.advanceMinutes(10);
    expect(await library.tap(1, { type: 'exit', ...stored(25) })).toMatchObject({ outcome: 'outdated', openGate: false });
    expect(await openSessions()).toBe(1);
  });

  it('do not seat a student who has already left', async () => {
    // The exit gate came back online first.
    expect((await library.tap(1, { type: 'exit', ...stored(5) })).outcome).toBe('nothing_to_end');
    expect((await library.tap(1, stored(50))).outcome).toBe('outdated');
    expect(await openSessions()).toBe(0);
  });

  it('are not compared with taps that were ignored, rejected or made by someone else', async () => {
    await library.tap(2);
    expect((await library.tap(1, stored(5))).outcome).toBe('allocated');
  });

  it('never affect live taps, even if a gate clock runs behind', async () => {
    await library.tap(1);
    await library.tap(1, { type: 'exit' });
    expect((await library.tap(1, { gate: 'ENTRY-2', occurredAt: minutesAgo(10) })).outcome).toBe('allocated');
  });
});
