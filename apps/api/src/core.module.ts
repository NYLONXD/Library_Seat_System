import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service.js';
import { Clock, SystemClock } from './common/clock.js';
import { ENV, loadEnv } from './config/env.js';
import { PrismaService } from './database/prisma.service.js';
import { OpeningHours } from './hours/opening-hours.js';
import { SettingsService } from './settings/settings.service.js';

/** Services every feature needs. Global, so feature modules import only other features. */
@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: loadEnv },
    { provide: Clock, useClass: SystemClock },
    PrismaService,
    SettingsService,
    AuditService,
    OpeningHours,
  ],
  exports: [ENV, Clock, PrismaService, SettingsService, AuditService, OpeningHours],
})
export class CoreModule {}
