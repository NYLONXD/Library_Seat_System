import { Module } from '@nestjs/common';
import { SeatMapController } from './seat-map.controller.js';
import { SeatMapService } from './seat-map.service.js';

@Module({ controllers: [SeatMapController], providers: [SeatMapService] })
export class SeatMapModule {}
