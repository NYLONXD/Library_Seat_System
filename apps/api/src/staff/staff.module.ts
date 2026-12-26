import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module.js';
import { StudentsModule } from '../students/students.module.js';
import { WaitlistModule } from '../waitlist/waitlist.module.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [StudentsModule, SessionsModule, WaitlistModule],
  controllers: [StaffController],
  providers: [StaffService],
})
export class StaffModule {}
