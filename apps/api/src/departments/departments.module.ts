import { Module } from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { DepartmentsController } from './departments.controller';
import { RoomsService } from './rooms.service';
import { RoomsController } from './rooms.controller';

@Module({
  controllers: [DepartmentsController, RoomsController],
  providers: [DepartmentsService, RoomsService],
  exports: [DepartmentsService, RoomsService],
})
export class DepartmentsModule {}
