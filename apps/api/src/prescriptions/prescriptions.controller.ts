import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { PrescriptionsService } from './prescriptions.service';
import { createPrescriptionSchema, updatePrescriptionSchema } from './dto';

@ApiTags('Prescriptions')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptions: PrescriptionsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.PHARMACIST, Role.PATIENT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.prescriptions.list(user, query);
  }

  @Get('pending-count')
  @Roles(Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  pending(@CurrentUser() user: AuthUser) {
    return this.prescriptions.pendingCount(user);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.PHARMACIST, Role.PATIENT)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prescriptions.get(user, id);
  }

  @Get(':id/pdf')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.PHARMACIST, Role.PATIENT)
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { bytes, code } = await this.prescriptions.prescriptionPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${code}.pdf"`);
    res.setHeader('Content-Length', bytes.length);
    res.end(Buffer.from(bytes));
  }

  @Post()
  @Roles(Role.DOCTOR)
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createPrescriptionSchema)) dto: any,
  ) {
    return this.prescriptions.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.DOCTOR, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePrescriptionSchema)) dto: any,
  ) {
    return this.prescriptions.update(user, id, dto);
  }

  @Post(':id/issue')
  @Roles(Role.DOCTOR)
  issue(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prescriptions.issue(user, id);
  }

  @Post(':id/cancel')
  @Roles(Role.DOCTOR, Role.HOSPITAL_ADMIN)
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prescriptions.cancel(user, id);
  }
}
