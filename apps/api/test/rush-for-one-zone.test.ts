import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seatOf, type TestLibrary } from './support/library.js';
import { everyoneTaps, expectExactlyOneHundredSeated, openCrowdedLibrary } from './support/rush.js';

describe('500 simultaneous entries by students who all prefer one zone', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await openCrowdedLibrary();
  });
  afterAll(() => library.close());

  it('fills that zone, then the others, and still seats exactly 100', async () => {
    await library.prisma.student.updateMany({ data: { preferredLevel: 2, preferredZone: 'C' } });

    const responses = await everyoneTaps(library);

    await expectExactlyOneHundredSeated(library, responses);
    expect(responses.filter((r) => seatOf(r).startsWith('L2-C-'))).toHaveLength(10);
  });
});
