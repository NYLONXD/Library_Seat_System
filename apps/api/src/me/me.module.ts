import { Module } from '@nestjs/common';
import { OffersModule } from '../offers/offers.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { StudentsModule } from '../students/students.module.js';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { MeController } from './me.controller.js';
import { MeService } from './me.service.js';

@Module({
  imports: [StudentsModule, SessionsModule, WaitlistModule, OffersModule],
  controllers: [MeController],
  providers: [MeService],
})
export class MeModule {}
