import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { PharmacyService } from './pharmacy.service';
import {
  adjustStockSchema,
  batchSchema,
  dispenseSchema,
  medicineSchema,
  updateMedicineSchema,
} from './dto';

@ApiTags('Pharmacy')
@ApiBearerAuth()
@Controller('pharmacy')
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Get('medicines')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.DOCTOR, Role.NURSE)
  listMedicines(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.pharmacy.listMedicines(user, query);
  }

  @Get('medicines/options')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.DOCTOR, Role.NURSE)
  medicineOptions(@CurrentUser() user: AuthUser, @Query('search') search?: string) {
    return this.pharmacy.medicineOptions(user, search);
  }

  @Get('medicines/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.DOCTOR, Role.NURSE)
  getMedicine(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.pharmacy.getMedicine(user, id);
  }

  @Post('medicines')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  createMedicine(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(medicineSchema)) dto: any,
  ) {
    return this.pharmacy.createMedicine(user, dto);
  }

  @Patch('medicines/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  updateMedicine(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMedicineSchema)) dto: any,
  ) {
    return this.pharmacy.updateMedicine(user, id, dto);
  }

  @Delete('medicines/:id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  archiveMedicine(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.pharmacy.archiveMedicine(user, id);
  }

  @Get('batches')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  listBatches(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.pharmacy.listBatches(user, query);
  }

  @Post('batches')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  addBatch(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(batchSchema)) dto: any) {
    return this.pharmacy.addBatch(user, dto);
  }

  @Post('stock/adjust')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  adjustStock(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(adjustStockSchema)) dto: any,
  ) {
    return this.pharmacy.adjustStock(user, dto);
  }

  @Post('dispense')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST)
  dispense(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(dispenseSchema)) dto: any) {
    return this.pharmacy.dispense(user, dto);
  }

  @Get('transactions')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.ACCOUNTANT)
  listTransactions(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.pharmacy.listTransactions(user, query);
  }

  @Get('alerts')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.NURSE)
  alerts(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.pharmacy.alerts(user, hospitalId);
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.ACCOUNTANT)
  stats(@CurrentUser() user: AuthUser, @Query('hospitalId') hospitalId?: string) {
    return this.pharmacy.stats(user, hospitalId);
  }
}
