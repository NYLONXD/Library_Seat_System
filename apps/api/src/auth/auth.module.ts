import { Global, Logger, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ENV, type Env } from '../config/env.js';
import { AuthController } from './auth.controller.js';
import { DemoDirectory } from './demo-directory.js';
import { TokensService } from './tokens.service.js';
import { UnconnectedDirectory } from './unconnected-directory.js';
import { UniversityDirectory } from './university-directory.js';

/** Return the university's real directory here once it is written. */
function chooseDirectory(env: Env): UniversityDirectory {
  if (env.DEMO_MODE) return new DemoDirectory(env.DEMO_PASSWORD);
  new Logger('Auth').warn('University logins are not connected. See auth/university-directory.ts');
  return new UnconnectedDirectory();
}

@Global()
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }])],
  controllers: [AuthController],
  providers: [TokensService, { provide: UniversityDirectory, useFactory: chooseDirectory, inject: [ENV] }],
  exports: [TokensService],
})
export class AuthModule {}
