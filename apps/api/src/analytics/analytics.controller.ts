import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../common/decorators';
import { AuthUser } from '../common/types';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.RECEPTIONIST,
    Role.LAB_TECHNICIAN,
    Role.PHARMACIST,
    Role.ACCOUNTANT,
    Role.PATIENT,
  )
  overview(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.analytics.overview(user, hospitalId);
  }

  @Get('revenue')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  revenue(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.revenue(user, query);
  }

  @Get('appointments')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.ACCOUNTANT)
  appointments(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.appointments(user, query);
  }

  @Get('patients')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.NURSE)
  patients(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.patients(user, query);
  }

  @Get('departments')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  departments(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.departments(user, query);
  }

  @Get('doctors')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  doctors(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.doctors(user, query);
  }

  @Get('pharmacy')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.ACCOUNTANT)
  pharmacy(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.pharmacyReport(user, query);
  }

  @Get('payments')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  payments(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.analytics.payments(user, query);
  }

  @Get('export')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.DOCTOR)
  async export(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const csv = await this.analytics.exportCsv(user, query);
    const report = query.report || 'revenue';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${report}-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.end(csv);
  }
}
