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
import { BillingService } from './billing.service';
import {
  createInvoiceSchema,
  fromAppointmentSchema,
  fromLabOrderSchema,
  fromPrescriptionSchema,
  updateInvoiceSchema,
} from './dto';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('summary')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  summary(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.billing.summary(user, hospitalId);
  }

  @Get('invoices')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.DOCTOR, Role.PATIENT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.billing.list(user, query);
  }

  @Get('invoices/export')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  async export(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const csv = await this.billing.exportCsv(user, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoices-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.end(csv);
  }

  @Get('invoices/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.DOCTOR, Role.PATIENT)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.billing.get(user, id);
  }

  @Get('invoices/:id/pdf')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  async pdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { bytes, code } = await this.billing.invoicePdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${code}.pdf"`);
    res.setHeader('Content-Length', bytes.length);
    res.end(Buffer.from(bytes));
  }

  @Post('invoices')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createInvoiceSchema)) dto: any) {
    return this.billing.create(user, dto);
  }

  @Post('invoices/from-appointment')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  fromAppointment(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(fromAppointmentSchema)) dto: any,
  ) {
    return this.billing.createFromAppointment(user, dto);
  }

  @Post('invoices/from-lab-order')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  fromLabOrder(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(fromLabOrderSchema)) dto: any,
  ) {
    return this.billing.createFromLabOrder(user, dto);
  }

  @Post('invoices/from-prescription')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  fromPrescription(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(fromPrescriptionSchema)) dto: any,
  ) {
    return this.billing.createFromPrescription(user, dto);
  }

  @Patch('invoices/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateInvoiceSchema)) dto: any,
  ) {
    return this.billing.update(user, id, dto);
  }

  @Post('invoices/:id/cancel')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.billing.cancel(user, id);
  }
}
