import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { SettingsService } from './settings.service';
import {
  gatewayKeysSchema,
  hospitalStatusSchema,
  subscriptionSchema,
  updateSettingsSchema,
} from './dto';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  get(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.settings.get(user, hospitalId);
  }

  @Patch()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateSettingsSchema)) dto: any,
  ) {
    return this.settings.update(user, dto);
  }

  @Post('gateways')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  saveGateway(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(gatewayKeysSchema)) dto: any,
  ) {
    return this.settings.saveGatewayKeys(user, dto);
  }

  @Delete('gateways/:provider')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  clearGateway(
    @CurrentUser() user: AuthUser,
    @Param('provider') provider: 'stripe' | 'razorpay',
    @Query('hospitalId') hospitalId?: string,
  ) {
    if (!['stripe', 'razorpay'].includes(provider)) {
      throw new BadRequestException('Unsupported gateway');
    }
    return this.settings.clearGatewayKeys(user, provider, hospitalId);
  }

  @Get('platform/stats')
  @Roles(Role.SUPER_ADMIN)
  platformStats(@CurrentUser() user: AuthUser) {
    return this.settings.platformStats(user);
  }

  @Get('hospitals')
  @Roles(Role.SUPER_ADMIN)
  hospitals(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.settings.listHospitals(user, query);
  }

  @Patch('hospitals/:id/status')
  @Roles(Role.SUPER_ADMIN)
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(hospitalStatusSchema)) dto: any,
  ) {
    return this.settings.setHospitalStatus(user, id, dto.status);
  }

  @Patch('hospitals/:id/subscription')
  @Roles(Role.SUPER_ADMIN)
  subscription(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(subscriptionSchema)) dto: any,
  ) {
    return this.settings.updateSubscription(user, id, dto);
  }
}
