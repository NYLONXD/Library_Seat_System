import { Module } from '@nestjs/common';
import { OffersModule } from '../offers/offers.module.js';
import { SeatsModule } from '../seats/seats.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { StudentsModule } from '../students/students.module.js';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { BreakHandler } from './break.handler.js';
import { EntryHandler } from './entry.handler.js';
import { ExitHandler } from './exit.handler.js';
import { GateController } from './gate.controller.js';
import { GateEventsService } from './gate-events.service.js';
import { TapProcessor } from './tap-processor.js';

@Module({
  imports: [StudentsModule, SeatsModule, SessionsModule, WaitlistModule, OffersModule],
  controllers: [GateController],
  providers: [TapProcessor, GateEventsService, EntryHandler, ExitHandler, BreakHandler],
})
export class GateModule {}
