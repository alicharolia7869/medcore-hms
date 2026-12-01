import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { LaboratoryModule } from '../laboratory/laboratory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PdfModule } from '../pdf/pdf.module';
import { PharmacyModule } from '../pharmacy/pharmacy.module';
import { SettingsModule } from '../settings/settings.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { PaymentWebhooksController, PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [AuditModule, NotificationsModule, PdfModule, LaboratoryModule, PharmacyModule, SettingsModule],
  controllers: [BillingController, PaymentsController, PaymentWebhooksController],
  providers: [BillingService, PaymentsService],
  exports: [BillingService, PaymentsService],
})
export class BillingModule {}
