import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { DepartmentsService } from './departments.service';
import { departmentSchema } from './dto';

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.RECEPTIONIST,
    Role.PATIENT,
    Role.ACCOUNTANT,
  )
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.departments.list(user, query);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.departments.get(user, id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(departmentSchema)) dto: any) {
    return this.departments.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(departmentSchema.partial())) dto: any,
  ) {
    return this.departments.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.departments.remove(user, id);
  }
}
