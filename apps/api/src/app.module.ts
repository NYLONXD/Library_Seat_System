import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { CoreModule } from './core.module.js';
import { GateModule } from './gate/gate.module.js';
import { HealthController } from './health.controller.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LiveModule } from './live/live.module.js';
import { MeModule } from './me/me.module.js';
import { SeatMapModule } from './seat-map/seat-map.module.js';
import { StaffModule } from './staff/staff.module.js';

@Module({
  imports: [CoreModule, AuthModule, GateModule, MeModule, StaffModule, SeatMapModule, JobsModule, LiveModule],
  controllers: [HealthController],
})
export class AppModule {}
