import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { ENV, type Env } from '../config/env.js';
import type { Tx } from '../database/prisma.service.js';
import { OpeningHours } from '../hours/opening-hours.js';
import { formatTime } from '../hours/zoned-time.js';
import { SettingsService } from '../settings/settings.service.js';

export interface Eta {
  /** Null when no seat is expected to free up before closing time. */
  expectedAt: Date | null;
  label: string;
}

/** Worked out on every read, so it is always based on the sessions as they are now. */
@Injectable()
export class EtaService {
  constructor(
    private readonly clock: Clock,
    private readonly settings: SettingsService,
    private readonly hours: OpeningHours,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * The k-th earliest expected end time, for the student in position k.
   *
   * Seats already promised do not count: a student with an offer is no longer part of the
   * position, and the seat held for them has no session, so it is not in the list either.
   *
   * Overstayed sessions do not count. Their expected end has passed but the seat is not
   * free, and nobody knows when it will be, so everyone waiting moves to a later time.
   */
  async forPosition(tx: Tx, position: number): Promise<Eta> {
    const now = this.clock.now();
    const session = await tx.session.findFirst({
      where: { endedAt: null, expectedEndAt: { gt: now } },
      orderBy: { expectedEndAt: 'asc' },
      skip: position - 1,
      select: { expectedEndAt: true },
    });
    const { closesAt } = this.hours.on(now, await this.settings.load(tx));

    if (!session || session.expectedEndAt >= closesAt) {
      return { expectedAt: null, label: 'no seat expected before closing time' };
    }
    const time = formatTime(session.expectedEndAt, this.env.LIBRARY_TIMEZONE);
    return { expectedAt: session.expectedEndAt, label: `expected around ${time}` };
  }
}
