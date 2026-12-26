import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { validate } from '../common/validate.js';
import { BreakHandler } from './break.handler.js';
import { EntryHandler } from './entry.handler.js';
import { ExitHandler } from './exit.handler.js';
import { GateDeviceGuard, GateId } from './gate-device.guard.js';
import { type GateTap, gateTapSchema } from './gate-tap.js';
import { TapProcessor } from './tap-processor.js';
import type { TapResponse } from './tap-result.js';

/**
 * Answers 200 for every tap that was processed, including rejected cards, so the gate
 * agent knows it can drop the event. Any other status means the event was not processed.
 */
@Controller('gate')
@UseGuards(GateDeviceGuard)
export class GateController {
  constructor(
    private readonly processor: TapProcessor,
    private readonly entryHandler: EntryHandler,
    private readonly exitHandler: ExitHandler,
    private readonly breakHandler: BreakHandler,
  ) {}

  @Post('entry')
  @HttpCode(200)
  entry(@GateId() gateId: string, @Body(validate(gateTapSchema)) tap: GateTap): Promise<TapResponse> {
    return this.processor.process(this.entryHandler, gateId, tap);
  }

  @Post('exit')
  @HttpCode(200)
  exit(@GateId() gateId: string, @Body(validate(gateTapSchema)) tap: GateTap): Promise<TapResponse> {
    return this.processor.process(this.exitHandler, gateId, tap);
  }

  @Post('break')
  @HttpCode(200)
  startBreak(@GateId() gateId: string, @Body(validate(gateTapSchema)) tap: GateTap): Promise<TapResponse> {
    return this.processor.process(this.breakHandler, gateId, tap);
  }
}
