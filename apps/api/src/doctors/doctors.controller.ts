import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { DoctorsService } from './doctors.service';
import { createDoctorSchema, schedulesSchema, updateDoctorSchema } from './dto';

const ALL_ROLES = [
  Role.SUPER_ADMIN,
  Role.HOSPITAL_ADMIN,
  Role.DOCTOR,
  Role.NURSE,
  Role.RECEPTIONIST,
  Role.PATIENT,
  Role.ACCOUNTANT,
  Role.LAB_TECHNICIAN,
  Role.PHARMACIST,
];

@ApiTags('Doctors')
@ApiBearerAuth()
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Get()
  @Roles(...ALL_ROLES)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.doctors.list(user, query);
  }

  @Get('options')
  @Roles(...ALL_ROLES)
  options(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.doctors.options(user, query);
  }

  @Get('me')
  @Roles(Role.DOCTOR)
  me(@CurrentUser() user: AuthUser) {
    return this.doctors.me(user);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.doctors.get(user, id);
  }

  @Get(':id/availability')
  @Roles(...ALL_ROLES)
  availability(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('date') date: string,
  ) {
    return this.doctors.availability(user, id, date);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createDoctorSchema)) dto: any) {
    return this.doctors.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDoctorSchema)) dto: any,
  ) {
    if (user.role === Role.DOCTOR && user.doctorId !== id) {
      throw new ForbiddenException('Doctors can only edit their own profile');
    }
    return this.doctors.update(user, id, dto);
  }

  @Put(':id/schedule')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR)
  setSchedule(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(schedulesSchema)) dto: any,
  ) {
    if (user.role === Role.DOCTOR && user.doctorId !== id) {
      throw new ForbiddenException('Doctors can only manage their own schedule');
    }
    return this.doctors.setSchedules(user, id, dto.schedules);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.doctors.remove(user, id);
  }
}
