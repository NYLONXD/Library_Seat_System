import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../database/prisma.service.js';
import { gateKeyMatches } from './gate-key.js';

type GateRequest = Request & { gateId?: string };

/** Lets a request through only with the id and key of an active gate device. */
@Injectable()
export class GateDeviceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GateRequest>();
    const id = request.header('x-gate-id');
    const key = request.header('x-gate-key');
    const device = id && key ? await this.prisma.gateDevice.findUnique({ where: { id } }) : null;

    if (!device?.isActive || !gateKeyMatches(key!, device.keyHash)) {
      throw new UnauthorizedException('Unknown gate or wrong key');
    }
    request.gateId = device.id;
    return true;
  }
}

/** The id of the gate that sent the request. Needs GateDeviceGuard on the route. */
export const GateId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<GateRequest>().gateId,
);
