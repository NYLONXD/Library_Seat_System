import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module.js';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { OffersService } from './offers.service.js';

@Module({ imports: [SessionsModule, WaitlistModule], providers: [OffersService], exports: [OffersService] })
export class OffersModule {}
