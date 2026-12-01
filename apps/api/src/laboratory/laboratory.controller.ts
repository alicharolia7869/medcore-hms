import {
  Body,
  Controller,
  Delete,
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
import { LaboratoryService } from './laboratory.service';
import {
  createLabOrderSchema,
  labResultEntrySchema,
  labStatusSchema,
  labTestSchema,
  updateLabOrderSchema,
  updateLabTestSchema,
} from './dto';

@ApiTags('Laboratory')
@ApiBearerAuth()
@Controller('laboratory')
export class LaboratoryController {
  constructor(private readonly laboratory: LaboratoryService) {}

  @Get('tests')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.LAB_TECHNICIAN)
  listTests(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.laboratory.listTests(user, query);
  }

  @Get('tests/options')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.LAB_TECHNICIAN)
  testOptions(@CurrentUser() user: AuthUser, @Query('search') search?: string) {
    return this.laboratory.testOptions(user, search);
  }

  @Post('tests')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.LAB_TECHNICIAN)
  createTest(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(labTestSchema)) dto: any) {
    return this.laboratory.createTest(user, dto);
  }

  @Patch('tests/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.LAB_TECHNICIAN)
  updateTest(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateLabTestSchema)) dto: any,
  ) {
    return this.laboratory.updateTest(user, id, dto);
  }

  @Delete('tests/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  archiveTest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.laboratory.archiveTest(user, id);
  }

  @Get('orders')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.LAB_TECHNICIAN,
    Role.RECEPTIONIST,
    Role.PATIENT,
  )
  listOrders(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.laboratory.listOrders(user, query);
  }

  @Get('orders/:id')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.LAB_TECHNICIAN,
    Role.RECEPTIONIST,
    Role.PATIENT,
  )
  getOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.laboratory.getOrder(user, id);
  }

  @Get('orders/:id/pdf')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.LAB_TECHNICIAN,
    Role.PATIENT,
  )
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { bytes, code } = await this.laboratory.reportPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${code}.pdf"`);
    res.setHeader('Content-Length', bytes.length);
    res.end(Buffer.from(bytes));
  }

  @Post('orders')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.RECEPTIONIST, Role.LAB_TECHNICIAN)
  createOrder(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createLabOrderSchema)) dto: any,
  ) {
    return this.laboratory.createOrder(user, dto);
  }

  @Patch('orders/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.LAB_TECHNICIAN)
  updateOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateLabOrderSchema)) dto: any,
  ) {
    return this.laboratory.updateOrder(user, id, dto);
  }

  @Post('orders/:id/status')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.LAB_TECHNICIAN)
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(labStatusSchema)) dto: any,
  ) {
    return this.laboratory.changeStatus(user, id, dto);
  }

  @Post('orders/:id/collect')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.NURSE, Role.LAB_TECHNICIAN)
  collect(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.laboratory.changeStatus(user, id, { status: 'SAMPLE_COLLECTED' });
  }

  @Post('orders/:id/results')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.LAB_TECHNICIAN, Role.DOCTOR)
  enterResults(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(labResultEntrySchema)) dto: any,
  ) {
    return this.laboratory.enterResults(user, id, dto);
  }

  @Post('orders/:id/approve')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR)
  approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.laboratory.approve(user, id);
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.LAB_TECHNICIAN)
  stats(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.laboratory.stats(user, hospitalId);
  }
}
