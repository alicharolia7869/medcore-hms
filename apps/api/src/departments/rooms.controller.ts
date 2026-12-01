import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { RoomsService } from './rooms.service';
import { roomOccupancySchema, roomSchema } from './dto';

@ApiTags('Rooms')
@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.ACCOUNTANT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.rooms.list(user, query);
  }

  @Get('summary')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.ACCOUNTANT)
  summary(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.rooms.summary(user, hospitalId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.NURSE)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(roomSchema)) dto: any) {
    return this.rooms.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.NURSE)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(roomSchema.partial())) dto: any,
  ) {
    return this.rooms.update(user, id, dto);
  }

  @Patch(':id/occupancy')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.NURSE, Role.RECEPTIONIST)
  occupancy(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(roomOccupancySchema)) dto: any,
  ) {
    return this.rooms.setOccupancy(user, id, dto.occupiedBeds);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.rooms.remove(user, id);
  }
}
