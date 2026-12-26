import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { HOUSEKEEPING_TASKS, type HousekeepingTask } from './housekeeping-task.js';

/** Runs the housekeeping tasks every `jobSeconds`, never two runs at once. */
@Injectable()
export class Housekeeper implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Housekeeper.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private current: Promise<void> = Promise.resolve();

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(HOUSEKEEPING_TASKS) private readonly tasks: readonly HousekeepingTask[],
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.RUN_JOBS) this.current = this.runAndSchedule();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.current;
  }

  /** Runs every task once. A task that fails is logged and does not stop the others. */
  async runOnce(): Promise<void> {
    for (const task of this.tasks) {
      try {
        const changed = await task.run();
        if (changed > 0) this.logger.log(`${task.constructor.name}: ${changed}`);
      } catch (error) {
        this.logger.error(`${task.constructor.name} failed`, error instanceof Error ? error.stack : error);
      }
    }
  }

  private async runAndSchedule(): Promise<void> {
    await this.runOnce();
    const seconds = await this.settings.load(this.prisma).then(
      (settings) => settings.jobSeconds,
      () => 30, // the database is unreachable, so try again later
    );
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.current = this.runAndSchedule();
    }, seconds * 1_000);
  }
}
