import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { UsersService } from './users.service';
import { createStaffSchema, resetStaffPasswordSchema, updateStaffSchema } from './dto';

@ApiTags('Staff')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.users.list(user, query);
  }

  @Get('role-summary')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.NURSE, Role.RECEPTIONIST)
  roleSummary(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.users.roleSummary(user, hospitalId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createStaffSchema)) dto: any) {
    return this.users.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateStaffSchema)) dto: any,
  ) {
    return this.users.update(user, id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  setActive(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    return this.users.setActive(user, id, Boolean(body?.isActive));
  }

  @Post(':id/reset-password')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  resetPassword(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(resetStaffPasswordSchema)) dto: any,
  ) {
    return this.users.resetPassword(user, id, dto.newPassword);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.users.remove(user, id);
  }
}
