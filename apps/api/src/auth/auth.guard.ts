import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { TokensService, type User } from './tokens.service.js';
import type { Role } from './university-directory.js';

type UserRequest = Request & { user?: User };

const ROLE = 'role';

/** An admin can do everything staff can. Students are separate from both. */
const ALLOWS: Record<Role, readonly Role[]> = {
  student: ['student'],
  staff: ['staff', 'admin'],
  admin: ['admin'],
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokensService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const needed = this.reflector.getAllAndOverride<Role>(ROLE, [context.getHandler(), context.getClass()]);
    const request = context.switchToHttp().getRequest<UserRequest>();
    const [scheme, token] = request.header('authorization')?.split(' ') ?? [];

    const user = scheme === 'Bearer' ? await this.tokens.read(token) : null;
    if (!user) throw new UnauthorizedException('Please sign in');
    if (!ALLOWS[needed].includes(user.role)) throw new ForbiddenException(`Only for ${needed}`);
    request.user = user;
    return true;
  }
}

/** Requires a signed-in user with this role. On a method it overrides the one on the class. */
export const Auth = (role: Role) => applyDecorators(SetMetadata(ROLE, role), UseGuards(AuthGuard));

/** The signed-in user. Needs @Auth on the route. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<UserRequest>().user,
);
