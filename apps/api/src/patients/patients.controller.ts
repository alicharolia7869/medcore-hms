import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { PatientsService } from './patients.service';
import { createPatientSchema, updatePatientSchema } from './dto';

const READ_ROLES = [
  Role.SUPER_ADMIN,
  Role.HOSPITAL_ADMIN,
  Role.DOCTOR,
  Role.NURSE,
  Role.RECEPTIONIST,
  Role.LAB_TECHNICIAN,
  Role.PHARMACIST,
  Role.ACCOUNTANT,
  Role.PATIENT,
];

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @Roles(...READ_ROLES)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.patients.list(user, query);
  }

  @Get('options')
  @Roles(...READ_ROLES)
  options(@CurrentUser() user: AuthUser, @Query('search') search?: string) {
    return this.patients.options(user, search);
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST)
  stats(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.patients.stats(user, hospitalId);
  }

  @Get('me')
  @Roles(Role.PATIENT)
  me(@CurrentUser() user: AuthUser) {
    return this.patients.me(user);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.patients.get(user, id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.NURSE)
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createPatientSchema)) dto: any,
  ) {
    return this.patients.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.RECEPTIONIST, Role.NURSE)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePatientSchema)) dto: any,
  ) {
    return this.patients.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.patients.remove(user, id);
  }
}
