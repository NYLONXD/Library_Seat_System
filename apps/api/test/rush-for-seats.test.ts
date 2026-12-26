import { afterAll, beforeAll, describe, it } from 'vitest';
import type { TestLibrary } from './support/library.js';
import { everyoneTaps, expectExactlyOneHundredSeated, openCrowdedLibrary } from './support/rush.js';

describe('500 simultaneous entries for 100 free seats', () => {
  let library: TestLibrary;
  beforeAll(async () => {
    library = await openCrowdedLibrary();
  });
  afterAll(() => library.close());

  it('seats exactly 100 students, one per seat, and queues the other 400', async () => {
    await expectExactlyOneHundredSeated(library, await everyoneTaps(library));
  });
});
