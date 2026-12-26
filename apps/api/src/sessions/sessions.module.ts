import { Module } from '@nestjs/common';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { SessionsService } from './sessions.service.js';

@Module({ imports: [WaitlistModule], providers: [SessionsService], exports: [SessionsService] })
export class SessionsModule {}
