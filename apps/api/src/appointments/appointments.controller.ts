import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { AppointmentsService } from './appointments.service';
import {
  appointmentStatusSchema,
  createAppointmentSchema,
  updateAppointmentSchema,
} from './dto';

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.PATIENT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.appointments.list(user, query);
  }

  @Get('calendar')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.PATIENT)
  calendar(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.appointments.calendar(user, query);
  }

  @Get('today')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.PATIENT)
  today(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.appointments.todaySummary(user, hospitalId);
  }

  @Get('slots')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.RECEPTIONIST, Role.PATIENT, Role.NURSE)
  slots(
    @CurrentUser() user: AuthUser,
    @Query('doctorId') doctorId: string,
    @Query('date') date: string,
  ) {
    return this.appointments.slots(user, doctorId, date);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.PATIENT)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.get(user, id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.DOCTOR, Role.NURSE, Role.PATIENT)
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createAppointmentSchema)) dto: any,
  ) {
    return this.appointments.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.DOCTOR)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAppointmentSchema)) dto: any,
  ) {
    return this.appointments.update(user, id, dto);
  }

  @Patch(':id/status')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.RECEPTIONIST,
    Role.DOCTOR,
    Role.NURSE,
    Role.PATIENT,
  )
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(appointmentStatusSchema)) dto: any,
  ) {
    return this.appointments.setStatus(user, id, dto.status, dto.note ?? undefined);
  }

  @Post(':id/check-in')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.NURSE, Role.DOCTOR)
  checkIn(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.checkIn(user, id);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.DOCTOR, Role.PATIENT)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.remove(user, id);
  }
}
