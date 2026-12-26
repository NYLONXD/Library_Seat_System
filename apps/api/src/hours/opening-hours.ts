import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import type { Settings } from '../settings/settings.schema.js';
import { localDate, previousDate, zonedInstant } from './zoned-time.js';

export interface DayHours {
  opensAt: Date;
  closesAt: Date;
  isExamDay: boolean;
  isOpen: boolean;
}

/** Works out when the library is open, with the later closing time on exam days. */
@Injectable()
export class OpeningHours {
  private readonly timeZone: string;

  constructor(@Inject(ENV) env: Pick<Env, 'LIBRARY_TIMEZONE'>) {
    this.timeZone = env.LIBRARY_TIMEZONE;
  }

  on(now: Date, settings: Settings): DayHours {
    const { opensAt, closesAt, isExamDay } = this.forDate(localDate(now, this.timeZone), settings);
    return { opensAt, closesAt, isExamDay, isOpen: opensAt <= now && now < closesAt };
  }

  /**
   * The most recent closing time that has passed. Anything started before it must have
   * ended, even if the server was switched off at closing time.
   */
  lastClosing(now: Date, settings: Settings): Date {
    const today = localDate(now, this.timeZone);
    const { closesAt } = this.forDate(today, settings);
    return closesAt <= now ? closesAt : this.forDate(previousDate(today), settings).closesAt;
  }

  private forDate(date: string, settings: Settings) {
    const isExamDay = settings.examPeriods.some(({ from, to }) => from <= date && date <= to);
    return {
      isExamDay,
      opensAt: zonedInstant(date, settings.opensAt, this.timeZone),
      closesAt: zonedInstant(date, isExamDay ? settings.examClosesAt : settings.closesAt, this.timeZone),
    };
  }
}
