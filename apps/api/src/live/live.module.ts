import { Module } from '@nestjs/common';
import { ChangeListener } from './change-listener.js';
import { LiveGateway } from './live.gateway.js';

@Module({ providers: [ChangeListener, LiveGateway] })
export class LiveModule {}
