import { Module } from '@nestjs/common';
import { OffersModule } from '../offers/offers.module.js';
import { SeatsModule } from '../seats/seats.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { StudentsModule } from '../students/students.module.js';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { Housekeeper } from './housekeeper.service.js';
import { HOUSEKEEPING_TASKS, type HousekeepingTask } from './housekeeping-task.js';
import { CloseLibraryTask } from './tasks/close-library.task.js';
import { ExpireBreaksTask } from './tasks/expire-breaks.task.js';
import { ExpireOffersTask } from './tasks/expire-offers.task.js';
import { FlagOverstaysTask } from './tasks/flag-overstays.task.js';
import { MatchWaitlistTask } from './tasks/match-waitlist.task.js';

// To add a task, write the class and put it in this list. They run in this order.
const TASKS = [CloseLibraryTask, ExpireBreaksTask, ExpireOffersTask, FlagOverstaysTask, MatchWaitlistTask];

@Module({
  imports: [StudentsModule, SeatsModule, SessionsModule, WaitlistModule, OffersModule],
  providers: [
    ...TASKS,
    { provide: HOUSEKEEPING_TASKS, useFactory: (...tasks: HousekeepingTask[]) => tasks, inject: TASKS },
    Housekeeper,
  ],
})
export class JobsModule {}
