import { Body, Controller, Get, HttpCode, Injectable, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { z } from 'zod';
import { validate } from '../common/validate.js';
import { PrismaService } from '../database/prisma.service.js';
import { TokensService, type User } from './tokens.service.js';
import { UniversityDirectory } from './university-directory.js';

const loginSchema = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) });

/** Counts attempts per account and address, because a whole campus can share one address. */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Request): Promise<string> {
    return `${request.ip} ${String(request.body?.username).slice(0, 100).toLowerCase()}`;
  }
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly directory: UniversityDirectory,
    private readonly tokens: TokensService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('accounts')
  accounts(): { isDemo: boolean } {
    return { isDemo: this.directory.isDemo };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  async login(@Body(validate(loginSchema)) body: z.infer<typeof loginSchema>): Promise<{ token: string; user: User }> {
    const found = await this.directory.verify(body.username, body.password);
    if (!found) throw new UnauthorizedException('Wrong username or password');

    let user: User = { id: found.username, name: found.name, role: found.role };
    if (found.role === 'student') {
      const student = await this.prisma.student.findUnique({ where: { studentNo: found.username } });
      if (!student) throw new UnauthorizedException('This student is not registered with the library');
      user = { id: student.id, name: student.name, role: 'student' };
    }
    return { token: await this.tokens.issue(user), user };
  }
}
