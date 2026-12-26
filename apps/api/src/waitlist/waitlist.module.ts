import { Module } from '@nestjs/common';
import { EtaService } from './eta.service.js';
import { SeatHandoverService } from './seat-handover.service.js';
import { WaitlistService } from './waitlist.service.js';

@Module({
  providers: [WaitlistService, SeatHandoverService, EtaService],
  exports: [WaitlistService, SeatHandoverService, EtaService],
})
export class WaitlistModule {}
