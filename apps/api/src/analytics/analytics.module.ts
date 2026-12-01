import { Module } from '@nestjs/common';
import { LaboratoryModule } from '../laboratory/laboratory.module';
import { PharmacyModule } from '../pharmacy/pharmacy.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [LaboratoryModule, PharmacyModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
