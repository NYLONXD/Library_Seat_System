import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import { ENV, type Env } from '../config/env.js';
import type { SeatStatus } from '../generated/prisma/client.js';

export type LibraryChange =
  | { kind: 'seat'; id: number; status: SeatStatus }
  | { kind: 'session' | 'waitlist'; studentId: string };

export interface ChangeHandlers {
  onChange(change: LibraryChange): void;
  /** The connection was lost for a while, so changes may have been missed. */
  onGap(): void;
}

const RETRY_MS = 2_000;

/** Listens for the notifications sent by the database triggers in the live_updates migration. */
@Injectable()
export class ChangeListener implements OnModuleDestroy {
  private readonly logger = new Logger(ChangeListener.name);
  private client?: pg.Client;
  private retry?: NodeJS.Timeout;
  private stopped = false;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async start(handlers: ChangeHandlers): Promise<void> {
    await this.connect(handlers, false);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.retry);
    await this.client?.end();
  }

  private async connect(handlers: ChangeHandlers, afterGap: boolean): Promise<void> {
    const client = new pg.Client({ connectionString: this.env.DATABASE_URL, keepAlive: true });
    let lost = false;
    const reconnect = (error?: Error) => {
      if (lost || this.stopped) return;
      lost = true;
      this.logger.warn(`Live updates paused: ${error?.message ?? 'connection closed'}`);
      client.end().catch(() => {});
      this.retry = setTimeout(() => void this.connect(handlers, true), RETRY_MS);
    };
    client.on('error', reconnect);
    client.on('end', () => reconnect());
    client.on('notification', ({ payload }) => handlers.onChange(JSON.parse(payload!) as LibraryChange));

    this.client = client;
    try {
      await client.connect();
      await client.query('LISTEN library_changes');
      if (afterGap) handlers.onGap();
    } catch (error) {
      reconnect(error as Error);
    }
  }
}
