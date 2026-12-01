import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/types';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.audit.list(user, query);
  }
}
