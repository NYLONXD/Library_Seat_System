import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TestLibrary } from './support/library.js';

describe('live updates', () => {
  let library: TestLibrary;
  let sockets: Socket[] = [];
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1], zones: ['A'], seatsPerZone: 2 }, students: 3, apis: 2 });
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());
  afterEach(() => {
    for (const socket of sockets) socket.disconnect();
    sockets = [];
  });

  /** Connects to one of the two API servers and records the events it receives. */
  async function connect(api: number, token?: string) {
    const socket = io(library.urls[api]!, { transports: ['websocket'], auth: { token } });
    sockets.push(socket);
    const events: [string, unknown?][] = [];
    socket.onAny((name: string, data) => events.push(data === undefined ? [name] : [name, data]));
    await new Promise<void>((resolve) => socket.once('ready', () => resolve()));
    await new Promise((resolve) => setTimeout(resolve, 400)); // let updates from the reset pass
    events.length = 0;
    return events;
  }
  const names = (events: [string, unknown?][]) => [...new Set(events.map(([name]) => name))].sort();

  it('reach browsers connected to any API server, and only those allowed to see them', async () => {
    const display = await connect(1);
    const staff = await connect(1, await library.signIn('staff'));
    const owner = await connect(0, await library.signIn(1));
    const other = await connect(0, await library.signIn(2));

    const response = await library.tap(1, { api: 0 });
    if (response.outcome !== 'allocated') throw new Error(response.outcome);

    await expect.poll(() => names(owner)).toEqual(['me', 'seats']);
    await expect.poll(() => names(staff)).toEqual(['seats', 'sessions']);
    await expect.poll(() => names(display)).toEqual(['seats']);
    expect(names(other)).toEqual(['seats']);
    expect(display).toEqual([['seats', [[response.session.seat.id, 'occupied']]]]);
  });

  it('tell a waiting student at once that a seat is being held for them', async () => {
    for (const n of [1, 2, 3]) await library.tap(n);
    const waiting = await connect(1, await library.signIn(3));
    const display = await connect(1);
    await library.tap(1, { type: 'exit' });
    await expect.poll(() => names(waiting)).toContain('me');
    await expect.poll(() => names(display)).toEqual(['queue', 'seats']);
  });

  it('are not sent for a change that is rolled back', async () => {
    const display = await connect(0);
    const undone = library.prisma.$transaction(async (tx) => {
      await tx.seat.updateMany({ data: { status: 'blocked' } });
      throw new Error('undo');
    });
    await expect(undone).rejects.toThrow('undo');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(display).toEqual([]);
  });
});
