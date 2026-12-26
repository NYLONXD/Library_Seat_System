import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import type { Actor } from '../audit/audit.service.js';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import type { User } from '../auth/tokens.service.js';
import { validate } from '../common/validate.js';
import { type Settings, settingsSchema } from '../settings/settings.schema.js';
import { StaffService } from './staff.service.js';

/** The university's staff id goes into the audit log, so every action can be traced to a person. */
function asActor(user: User): Actor {
  return { type: user.role, id: user.id };
}

@Controller('admin')
@Auth('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('attention')
  attention() {
    return this.staff.attention();
  }

  @Get('seats/:id')
  seat(@Param('id', ParseIntPipe) id: number) {
    return this.staff.seat(id);
  }

  @Post('seats/:id/block')
  @HttpCode(204)
  block(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.staff.block(id, asActor(user));
  }

  @Post('seats/:id/unblock')
  @HttpCode(204)
  unblock(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.staff.unblock(id, asActor(user));
  }

  @Post('sessions/:id/release')
  @HttpCode(204)
  release(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.staff.release(id, asActor(user));
  }

  @Get('settings')
  settings() {
    return this.staff.loadSettings();
  }

  @Put('settings')
  @Auth('admin')
  saveSettings(@Body(validate(settingsSchema)) settings: Settings, @CurrentUser() user: User) {
    return this.staff.saveSettings(settings, asActor(user));
  }
}
