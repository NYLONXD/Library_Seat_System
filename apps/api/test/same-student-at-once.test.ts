import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TestLibrary } from './support/library.js';
import { all } from './support/rush.js';

describe('one student tapping many times at once', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 60 }, students: 1, apis: 4 });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  it('gives one student one seat when the card is tapped 50 times at once', async () => {
    const responses = await all(
      Array.from({ length: 50 }, (_, i) =>
        library.tap(1, { api: i, gate: `${i % 4 < 2 ? 'ENTRY' : 'EXIT'}-${(i % 2) + 1}` }),
      ),
    );

    expect(responses.filter((r) => r.outcome === 'allocated')).toHaveLength(1);
    expect(await library.prisma.session.count()).toBe(1);
    expect(await library.prisma.seat.count({ where: { status: 'occupied' } })).toBe(1);
  });

  it('processes an event once when the same event_id is sent 50 times at once', async () => {
    const eventId = randomUUID();
    const responses = await all(Array.from({ length: 50 }, (_, i) => library.tap(1, { eventId, api: i })));

    expect(responses.filter((r) => !r.replayed)).toHaveLength(1);
    const [first] = responses.filter((r) => !r.replayed);
    for (const response of responses) expect({ ...response, replayed: false }).toEqual(first);
    expect(await library.prisma.session.count()).toBe(1);
    expect(await library.prisma.gateEvent.count()).toBe(1);
  });
});
