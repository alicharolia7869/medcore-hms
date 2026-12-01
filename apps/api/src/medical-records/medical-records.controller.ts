import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { MedicalRecordsService } from './medical-records.service';
import {
  createMedicalRecordSchema,
  updateMedicalRecordSchema,
  vitalsSchema,
  voidRecordSchema,
} from './dto';

@ApiTags('Medical Records')
@ApiBearerAuth()
@Controller('medical-records')
export class MedicalRecordsController {
  constructor(private readonly records: MedicalRecordsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.PATIENT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.records.list(user, query);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.PATIENT)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.records.get(user, id);
  }

  @Post()
  @Roles(Role.DOCTOR)
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createMedicalRecordSchema)) dto: any,
  ) {
    return this.records.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.DOCTOR, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMedicalRecordSchema)) dto: any,
  ) {
    return this.records.update(user, id, dto);
  }

  @Patch(':id/vitals')
  @Roles(Role.DOCTOR, Role.NURSE, Role.HOSPITAL_ADMIN)
  vitals(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(vitalsSchema)) dto: any,
  ) {
    return this.records.recordVitals(user, id, dto);
  }

  @Post(':id/void')
  @Roles(Role.DOCTOR, Role.HOSPITAL_ADMIN)
  void(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(voidRecordSchema)) dto: any,
  ) {
    return this.records.void(user, id, dto.reason);
  }
}
