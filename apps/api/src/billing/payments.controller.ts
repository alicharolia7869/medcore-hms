import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUser, Public, Roles } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';
import { PaymentsService } from './payments.service';
import { gatewayOrderSchema, recordPaymentSchema, refundSchema, verifyPaymentSchema } from './dto';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('gateway/status')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  gatewayStatus(@CurrentUser() user: AuthUser) {
    return this.payments.gatewayStatus(user);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string | undefined>) {
    return this.payments.list(user, query);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.get(user, id);
  }

  @Get(':id/pdf')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  async receipt(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { bytes, code } = await this.payments.receiptPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${code}.pdf"`);
    res.setHeader('Content-Length', bytes.length);
    res.end(Buffer.from(bytes));
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST)
  record(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(recordPaymentSchema)) dto: any) {
    return this.payments.record(user, dto);
  }

  @Post('gateway/order')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  gatewayOrder(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(gatewayOrderSchema)) dto: any,
  ) {
    return this.payments.createGatewayOrder(user, dto);
  }

  @Post(':id/verify')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT, Role.RECEPTIONIST, Role.PATIENT)
  verify(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(verifyPaymentSchema)) dto: any,
  ) {
    return this.payments.verify(user, id, dto);
  }

  @Post(':id/refund')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT)
  refund(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(refundSchema)) dto: any,
  ) {
    return this.payments.refund(user, id, dto);
  }
}

@ApiTags('Payments')
@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post('stripe')
  @HttpCode(200)
  stripe(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body ?? {});
    return this.payments.handleWebhook('stripe', headers, raw);
  }

  @Public()
  @Post('razorpay')
  @HttpCode(200)
  razorpay(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body ?? {});
    return this.payments.handleWebhook('razorpay', headers, raw);
  }
}
