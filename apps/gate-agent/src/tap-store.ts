import { mkdir, open, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Tap } from './tap.js';

export interface StoredTap {
  /** Its place in the queue. */
  key: string;
  tap: Tap;
}

/** Keeps taps safe, in the order they came in, until the library has processed them. */
export interface TapStore {
  /** Everything left from before, oldest first. */
  load(): Promise<StoredTap[]>;
  add(tap: Tap): Promise<StoredTap>;
  remove(stored: StoredTap): Promise<void>;
  /** Takes a tap out of the queue, but keeps it for someone to look at. */
  setAside(stored: StoredTap, reason: string): Promise<void>;
}

/** One small file per tap. After a power cut a file is there completely or not at all. */
export class FileTapStore implements TapStore {
  private readonly queue: string;
  private readonly aside: string;
  private nextNumber = 1;
  private lastWrite: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.queue = join(dataDir, 'queue');
    this.aside = join(dataDir, 'set-aside');
  }

  async load(): Promise<StoredTap[]> {
    await mkdir(this.queue, { recursive: true });
    await mkdir(this.aside, { recursive: true });
    const taps: StoredTap[] = [];
    for (const key of (await readdir(this.queue)).sort()) {
      const path = join(this.queue, key);
      if (!key.endsWith('.json')) {
        await rm(path); // the power went out while it was being written
        continue;
      }
      this.nextNumber = Number.parseInt(key, 10) + 1;
      try {
        taps.push({ key, tap: JSON.parse(await readFile(path, 'utf8')) as Tap });
      } catch {
        await rename(path, join(this.aside, `unreadable-${Date.now()}-${key}`)); // a damaged disk must not stop the gate
      }
    }
    return taps;
  }

  add(tap: Tap): Promise<StoredTap> {
    const key = `${String(this.nextNumber++).padStart(12, '0')}.json`;
    // One at a time, so that a later tap is never on disk before an earlier one.
    const write = this.lastWrite.catch(() => {}).then(() => this.write(key, tap));
    this.lastWrite = write;
    return write.then(() => ({ key, tap }));
  }

  async remove({ key }: StoredTap): Promise<void> {
    await rm(join(this.queue, key), { force: true });
  }

  async setAside(stored: StoredTap, reason: string): Promise<void> {
    await writeFile(join(this.aside, `${stored.tap.eventId}.json`), JSON.stringify({ reason, ...stored.tap }, null, 2));
    await this.remove(stored);
  }

  private async write(key: string, tap: Tap): Promise<void> {
    const path = join(this.queue, key);
    const file = await open(`${path}.tmp`, 'w');
    try {
      await file.writeFile(JSON.stringify(tap));
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(`${path}.tmp`, path);
    if (process.platform !== 'win32') await this.syncFolder();
  }

  /** On Linux the new name is only safe once the folder is on disk too. Windows does this by itself. */
  private async syncFolder(): Promise<void> {
    const folder = await open(this.queue, 'r');
    try {
      await folder.sync();
    } finally {
      await folder.close();
    }
  }
}
