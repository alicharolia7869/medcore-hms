import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { HospitalsService } from './hospitals.service';
import { CurrentUser, Public, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import {
  createHospitalSchema,
  updateHospitalSchema,
  updateSubscriptionSchema,
} from './dto';

@ApiTags('Hospitals')
@ApiBearerAuth()
@Controller('hospitals')
export class HospitalsController {
  constructor(private readonly hospitals: HospitalsService) {}

  @Public()
  @Get('public')
  async publicList() {
    const result = await this.hospitals.list(
      { role: Role.SUPER_ADMIN } as AuthUser,
      { pageSize: '100', status: 'VERIFIED' },
    );
    return result.data.map((h) => ({
      id: h.id,
      name: h.name,
      slug: h.slug,
      city: h.city,
      state: h.state,
      logoUrl: h.logoUrl,
    }));
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.hospitals.list(user, query);
  }

  @Get('stats/platform')
  @Roles(Role.SUPER_ADMIN)
  platformStats(@CurrentUser() user: AuthUser) {
    return this.hospitals.platformStats(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hospitals.get(user, id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createHospitalSchema)) dto: any) {
    return this.hospitals.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateHospitalSchema)) dto: any,
  ) {
    return this.hospitals.update(user, id, dto);
  }

  @Post(':id/verify')
  @Roles(Role.SUPER_ADMIN)
  verify(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hospitals.setStatus(user, id, 'VERIFIED');
  }

  @Post(':id/suspend')
  @Roles(Role.SUPER_ADMIN)
  suspend(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hospitals.setStatus(user, id, 'SUSPENDED');
  }

  @Post(':id/activate')
  @Roles(Role.SUPER_ADMIN)
  activate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hospitals.setStatus(user, id, 'VERIFIED');
  }

  @Put(':id/subscription')
  @Roles(Role.SUPER_ADMIN)
  subscription(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateSubscriptionSchema)) dto: any,
  ) {
    return this.hospitals.updateSubscription(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hospitals.remove(user, id);
  }
}
