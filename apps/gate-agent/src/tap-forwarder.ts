import { EventEmitter } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Library } from './library.js';
import { log } from './log.js';
import { storedOffline, type Tap, type TapAnswer } from './tap.js';
import type { StoredTap, TapStore } from './tap-store.js';

export interface Timing {
  /** How long a student waits for the library before the gate opens anyway. */
  answerWithinMs: number;
  /** The longest pause between two tries to reach the library. */
  retryMs: number;
}

/** After this many failures in a row the library counts as offline. */
const OFFLINE_AFTER = 3;
/** One tap that always breaks the library must not hold up all the others for ever. */
const MAX_SERVER_ERRORS = 5;
/** A late answer is worth showing only while the student is still at the gate. */
const SHOW_LATE_WITHIN_MS = 10_000;

/** The library will never accept this tap, for example because the card number makes no sense. */
export class TapRefused extends Error {}

interface QueuedTap {
  stored: StoredTap;
  receivedAt: number;
  serverErrors: number;
  result?: TapAnswer | TapRefused;
  done: PromiseWithResolvers<void>;
}

/**
 * Sends taps to the library one by one, in the order they came in. Each tap is on disk
 * before it is sent and stays there until the library has answered, so none is lost.
 */
export class TapForwarder {
  /** Every answer given at this gate, for a screen beside the card reader. */
  readonly answers = new EventEmitter<{ answer: [TapAnswer] }>();
  private readonly queue: QueuedTap[] = [];
  private readonly stopping = new AbortController();
  private newest?: QueuedTap;
  private failures = 0;
  /** Until the library answers again, the gate opens at once instead of waiting for it. */
  private isOffline = false;
  private wakeUp = () => {};

  constructor(
    private readonly store: TapStore,
    private readonly library: Library,
    private readonly timing: Timing = { answerWithinMs: 1_500, retryMs: 2_000 },
  ) {}

  get status() {
    return { online: !this.isOffline, waiting: this.queue.length };
  }

  async start(): Promise<void> {
    const left = await this.store.load();
    // Their gate opened long ago, so they are sent as stored taps.
    for (const { key, tap } of left) this.enqueue({ key, tap: { ...tap, offline: true } }, 0);
    if (left.length > 0) log(`${left.length} taps are left from before`);
    void this.run();
  }

  stop(): void {
    this.stopping.abort();
    this.wakeUp();
  }

  /** Always answers in a moment. If the library does not, the gate opens and the tap is sent later. */
  async accept(tap: Tap): Promise<TapAnswer> {
    // A reader that heard nothing sends the same event again.
    const queued = this.queue.find(({ stored }) => stored.tap.eventId === tap.eventId) ?? this.enqueue(await this.save(tap));
    if (!this.isOffline) {
      await Promise.race([queued.done.promise, sleep(this.timing.answerWithinMs, undefined, { ref: false })]);
    }
    if (queued.result instanceof TapRefused) throw queued.result;
    if (queued.result) return queued.result;

    this.goOffline('no answer in time');
    queued.stored.tap.offline = true;
    const answer = storedOffline(tap);
    this.answers.emit('answer', answer);
    return answer;
  }

  private goOffline(reason: string): void {
    if (!this.isOffline) log(`The library does not take taps, so they are kept here: ${reason}`);
    this.isOffline = true;
  }

  private async save(tap: Tap): Promise<StoredTap> {
    try {
      return await this.store.add(tap);
    } catch (error) {
      log(`Could not save a tap, so it is lost if this computer stops now: ${(error as Error).message}`);
      return { key: 'not-saved', tap };
    }
  }

  private enqueue(stored: StoredTap, receivedAt = Date.now()): QueuedTap {
    const queued = { stored, receivedAt, serverErrors: 0, done: Promise.withResolvers<void>() };
    this.queue.push(queued);
    this.newest = queued;
    this.wakeUp();
    return queued;
  }

  private async run(): Promise<void> {
    while (!this.stopping.signal.aborted) {
      const next = this.queue[0];
      if (next) await this.process(next);
      else await new Promise<void>((resolve) => (this.wakeUp = resolve));
    }
  }

  private async process(next: QueuedTap): Promise<void> {
    const sent = await this.library.send(next.stored.tap);
    if (this.stopping.signal.aborted) return;

    if (sent.kind === 'failed') {
      this.failures += 1;
      if (this.failures >= OFFLINE_AFTER) this.goOffline(sent.reason);
      if (sent.isServerError) next.serverErrors += 1;
      const isTapTheProblem = next.serverErrors >= MAX_SERVER_ERRORS && (await this.library.isHealthy());
      if (!isTapTheProblem) {
        const pause = Math.min(250 * 2 ** (this.failures - 1), this.timing.retryMs);
        await sleep(pause, undefined, { signal: this.stopping.signal }).catch(() => {});
        return;
      }
    }

    if (this.isOffline) log(`The library takes taps again. ${this.queue.length} to send`);
    this.isOffline = false;
    this.failures = 0;
    await this.finish(next, sent.kind === 'answered' ? sent.answer : new TapRefused(sent.reason));
  }

  private async finish(queued: QueuedTap, result: TapAnswer | TapRefused): Promise<void> {
    const { stored, receivedAt } = queued;
    this.queue.shift();
    queued.result = result;
    queued.done.resolve();

    if (result instanceof TapRefused) {
      log(`Set aside the tap ${stored.tap.eventId}: ${result.message}`);
      await this.store.setAside(stored, result.message).catch((error: Error) => log(`Could not set it aside: ${error.message}`));
      return;
    }
    // Once the next student has tapped, an old answer on the screen would send them to the wrong seat.
    const isStillHere = queued === this.newest && Date.now() - receivedAt < SHOW_LATE_WITHIN_MS;
    if (!stored.tap.offline || isStillHere) this.answers.emit('answer', result);
    // If this fails, the tap is sent once more after a restart, and the library repeats its answer.
    await this.store.remove(stored).catch((error: Error) => log(`Could not delete a sent tap: ${error.message}`));
  }
}
