import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { SeatMapService } from './seat-map.service.js';

/** Public: the level displays have nobody signed in. */
@Controller()
export class SeatMapController {
  constructor(private readonly seatMap: SeatMapService) {}

  @Get('seats/summary')
  summary() {
    return this.seatMap.summary();
  }

  @Get('seats')
  seats(@Query('level', ParseIntPipe) level: number) {
    return this.seatMap.seatsOn(level);
  }

  @Get('waitlist/calls')
  calls() {
    return this.seatMap.calls();
  }
}
