import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { Auth, CurrentUser } from '../auth/auth.guard.js';
import type { User } from '../auth/tokens.service.js';
import { validate } from '../common/validate.js';
import { MeService } from './me.service.js';

const preferencesSchema = z.object({
  preferredLevel: z.number().int().min(1).max(100).nullable(),
  preferredZone: z.string().regex(/^[A-Z]$/).nullable(),
});

@Controller()
@Auth('student')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get('me/session')
  session(@CurrentUser() user: User) {
    return this.me.session(user.id);
  }

  @Post('me/extend')
  @HttpCode(200)
  extend(@CurrentUser() user: User) {
    return this.me.extend(user.id);
  }

  @Get('waitlist/me')
  waitlist(@CurrentUser() user: User) {
    return this.me.waitlistPlace(user.id);
  }

  @Post('me/claim')
  @HttpCode(200)
  claim(@CurrentUser() user: User) {
    return this.me.claim(user.id);
  }

  @Get('me/preferences')
  preferences(@CurrentUser() user: User) {
    return this.me.preferences(user.id);
  }

  @Put('me/preferences')
  savePreferences(
    @CurrentUser() user: User,
    @Body(validate(preferencesSchema)) preferences: z.infer<typeof preferencesSchema>,
  ) {
    return this.me.savePreferences(user.id, preferences);
  }
}
