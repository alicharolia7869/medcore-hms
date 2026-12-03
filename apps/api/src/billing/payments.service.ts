import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceStatus, PaymentMethod, PaymentStatus, Prisma, Role } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PdfService, formatDateLong, formatMoney } from '../pdf/pdf.service';
import { AuthUser } from '../common/types';
import {
  dateRange,
  normalizePagination,
  paginationMeta,
  round2,
  tenantScope,
  toNumber,
} from '../common/utils';
import { BillingService } from './billing.service';
import { SettingsService } from '../settings/settings.service';

const STRIPE_API = 'https://api.stripe.com/v1';
const RAZORPAY_API = 'https://api.razorpay.com/v1';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdf: PdfService,
    private readonly billing: BillingService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  private scopedWhere(user: AuthUser, query: Record<string, string | undefined>): Prisma.PaymentWhereInput {
    const where: Prisma.PaymentWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked');
      where.invoice = { patientId: user.patientId };
    }
    if (query.status) where.status = query.status as PaymentStatus;
    if (query.method) where.method = query.method as PaymentMethod;
    if (query.invoiceId) where.invoiceId = query.invoiceId;
    if (user.role !== Role.PATIENT && query.patientId) where.invoice = { patientId: query.patientId };
    if (query.from || query.to) where.createdAt = dateRange(query.from, query.to);
    if (query.search) {
      where.OR = [
        { receiptNumber: { contains: query.search, mode: 'insensitive' } },
        { transactionRef: { contains: query.search, mode: 'insensitive' } },
        { invoice: { invoiceNumber: { contains: query.search, mode: 'insensitive' } } },
        { invoice: { patient: { firstName: { contains: query.search, mode: 'insensitive' } } } },
        { invoice: { patient: { lastName: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }
    return where;
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              totalAmount: true,
              balanceDue: true,
              patient: { select: { id: true, patientCode: true, firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, ...this.scopedWhere(user, {}) },
      include: {
        invoice: {
          include: {
            patient: { select: { id: true, patientCode: true, firstName: true, lastName: true, phone: true } },
            hospital: true,
            items: true,
          },
        },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  private async nextReceiptNumber(hospitalId: string) {
    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { code: true },
    });
    const count = await this.prisma.payment.count({ where: { hospitalId } });
    return `RCPT-${hospital.code}-${String(count + 1).padStart(5, '0')}`;
  }

  private async loadInvoice(user: AuthUser, invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, ...tenantScope(user) },
      include: { patient: { select: { firstName: true, lastName: true, userId: true } }, hospital: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (([InvoiceStatus.CANCELLED, InvoiceStatus.REFUNDED] as InvoiceStatus[]).includes(invoice.status)) {
      throw new BadRequestException('This invoice is closed and cannot accept payments');
    }
    if (invoice.status === InvoiceStatus.DRAFT) {
      throw new BadRequestException('Issue the invoice before recording a payment');
    }
    if (toNumber(invoice.balanceDue) <= 0) {
      throw new BadRequestException('This invoice has already been paid in full');
    }
    return invoice;
  }

  async record(user: AuthUser, dto: any) {
    const invoice = await this.loadInvoice(user, dto.invoiceId);
    const amount = round2(Number(dto.amount));
    const balance = toNumber(invoice.balanceDue);
    if (amount > balance + 0.01) {
      throw new BadRequestException(`Amount exceeds the outstanding balance of ${formatMoney(balance)}`);
    }
    if (amount <= 0) throw new BadRequestException('Amount must be greater than zero');

    const payment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          hospitalId: invoice.hospitalId,
          invoiceId: invoice.id,
          receiptNumber: await this.nextReceiptNumber(invoice.hospitalId),
          amount,
          method: dto.method as PaymentMethod,
          status: PaymentStatus.SUCCESS,
          transactionRef: dto.transactionRef || null,
          notes: dto.notes,
          paidAt: new Date(),
          verifiedAt: new Date(),
          createdById: user.id,
        },
      });
      await this.billing.recalculate(tx, invoice.id);
      return created;
    });

    await this.afterPaymentSuccess(invoice, payment);
    await this.audit.log({
      userId: user.id,
      hospitalId: invoice.hospitalId,
      action: 'CREATE',
      entity: 'Payment',
      entityId: payment.id,
      description: `${dto.method} payment ${formatMoney(amount)} recorded for ${invoice.invoiceNumber}`,
      metadata: { invoiceId: invoice.id, amount },
    });
    return payment;
  }

  private async afterPaymentSuccess(
    invoice: { id: string; invoiceNumber: string; hospitalId: string; patient: { userId: string | null; firstName: string; lastName: string } },
    payment: { id: string; amount: any; receiptNumber: string },
  ) {
    if (invoice.patient.userId) {
      await this.notifications.create({
        userId: invoice.patient.userId,
        hospitalId: invoice.hospitalId,
        type: 'PAYMENT_RECEIVED',
        severity: 'SUCCESS',
        title: 'Payment received',
        message: `We received ${formatMoney(toNumber(payment.amount))} for invoice ${invoice.invoiceNumber}. Receipt ${payment.receiptNumber}.`,
        link: `/billing?tab=invoices&invoice=${invoice.id}`,
      });
    }
    await this.notifications.notifyRoles(invoice.hospitalId, [Role.ACCOUNTANT], {
      type: 'PAYMENT_RECEIVED',
      severity: 'INFO',
      title: 'Payment recorded',
      message: `${invoice.invoiceNumber} — ${formatMoney(toNumber(payment.amount))} — ${payment.receiptNumber}.`,
      link: `/billing?tab=payments&payment=${payment.id}`,
    });
  }

  private async gatewayConfig(provider: 'stripe' | 'razorpay', hospitalId?: string) {
    if (hospitalId) {
      const stored = await this.settings.credentialsFor(hospitalId, provider);
      if (stored && provider === 'stripe' && 'secretKey' in stored) {
        return {
          key: stored.secretKey,
          webhook: stored.webhookSecret || this.config.get<string>('STRIPE_WEBHOOK_SECRET') || '',
          source: 'hospital' as const,
        };
      }
      if (stored && provider === 'razorpay' && 'keyId' in stored) {
        return {
          keyId: stored.keyId,
          keySecret: stored.keySecret,
          webhook: stored.webhookSecret || this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') || '',
          source: 'hospital' as const,
        };
      }
    }
    if (provider === 'stripe') {
      const key = this.config.get<string>('STRIPE_SECRET_KEY') || '';
      if (!key) throw new BadRequestException('Stripe is not configured on this server');
      return { key, webhook: this.config.get<string>('STRIPE_WEBHOOK_SECRET') || '', source: 'server' as const };
    }
    const keyId = this.config.get<string>('RAZORPAY_KEY_ID') || '';
    const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET') || '';
    if (!keyId || !keySecret) throw new BadRequestException('Razorpay is not configured on this server');
    return {
      keyId,
      keySecret,
      webhook: this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') || '',
      source: 'server' as const,
    };
  }

  private async gatewayFetch(url: string, init: RequestInit, provider: string) {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
    } catch (error: any) {
      this.logger.error(`${provider} request failed: ${error?.message ?? error}`);
      throw new BadRequestException(`Unable to reach ${provider}. Please try another payment method.`);
    }
    const text = await response.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    if (!response.ok) {
      const message =
        body?.error?.message ||
        body?.error?.description ||
        body?.message ||
        `Payment gateway rejected the request (${response.status})`;
      this.logger.warn(`${provider} error ${response.status}: ${message}`);
      throw new BadRequestException(message);
    }
    return body;
  }

  async createGatewayOrder(user: AuthUser, dto: any) {
    const provider = dto.provider as 'stripe' | 'razorpay';
    const invoice = await this.loadInvoice(user, dto.invoiceId);
    const config = await this.gatewayConfig(provider, invoice.hospitalId);
    const amount = round2(Number(dto.amount ?? toNumber(invoice.balanceDue)));
    if (amount > toNumber(invoice.balanceDue) + 0.01 || amount <= 0) {
      throw new BadRequestException('Invalid payment amount for this invoice');
    }
    const currency = (invoice.hospital.currency || 'INR').toLowerCase();

    const payment = await this.prisma.payment.create({
      data: {
        hospitalId: invoice.hospitalId,
        invoiceId: invoice.id,
        receiptNumber: await this.nextReceiptNumber(invoice.hospitalId),
        amount,
        method: provider === 'stripe' ? PaymentMethod.STRIPE : PaymentMethod.RAZORPAY,
        status: PaymentStatus.PENDING,
        notes: `Online payment initiated for ${invoice.invoiceNumber}`,
        createdById: user.id,
      },
    });

    try {
      if (provider === 'stripe') {
        const body = new URLSearchParams();
        body.set('amount', String(Math.round(amount * 100)));
        body.set('currency', currency);
        body.set('automatic_payment_methods[enabled]', 'true');
        body.set('description', `Invoice ${invoice.invoiceNumber}`);
        body.set('metadata[invoiceId]', invoice.id);
        body.set('metadata[paymentId]', payment.id);
        const intent = await this.gatewayFetch(
          `${STRIPE_API}/payment_intents`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${(config as { key: string }).key}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: body.toString(),
          },
          'Stripe',
        );
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { gatewayOrderId: intent.id },
        });
        await this.audit.log({
          userId: user.id,
          hospitalId: invoice.hospitalId,
          action: 'CREATE',
          entity: 'Payment',
          entityId: payment.id,
          description: `Stripe payment intent created for ${invoice.invoiceNumber}`,
        });
        return {
          provider,
          paymentId: payment.id,
          amount,
          clientSecret: intent.client_secret,
          publishableKeyHint: 'Use the Stripe publishable key configured in the web app',
        };
      }

      const auth = Buffer.from(`${(config as { keyId: string; keySecret: string }).keyId}:${(config as { keyId: string; keySecret: string }).keySecret}`).toString('base64');
      const order = await this.gatewayFetch(
        `${RAZORPAY_API}/orders`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(amount * 100),
            currency: (invoice.hospital.currency || 'INR').toUpperCase(),
            receipt: payment.id,
            notes: { invoiceId: invoice.id, paymentId: payment.id, invoiceNumber: invoice.invoiceNumber },
          }),
        },
        'Razorpay',
      );
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { gatewayOrderId: order.id },
      });
      await this.audit.log({
        userId: user.id,
        hospitalId: invoice.hospitalId,
        action: 'CREATE',
        entity: 'Payment',
        entityId: payment.id,
        description: `Razorpay order created for ${invoice.invoiceNumber}`,
      });
      return {
        provider,
        paymentId: payment.id,
        amount,
        orderId: order.id,
        keyId: (config as { keyId: string }).keyId,
        currency: order.currency,
      };
    } catch (error) {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED } });
      throw error;
    }
  }

  private verifyStripeSignature(rawBody: string, header: string | undefined, secret: string) {
    if (!header) return false;
    const parts = header.split(',').reduce<Record<string, string>>((acc, part) => {
      const [key, value] = part.split('=');
      if (key && value) acc[key] = value;
      return acc;
    }, {});
    if (!parts.t || !parts.v1) return false;
    const expected = createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    return this.safeCompare(expected, parts.v1);
  }

  private verifyRazorpaySignature(rawBody: string, header: string | undefined, secret: string) {
    if (!header) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    return this.safeCompare(expected, header);
  }

  private safeCompare(a: string, b: string) {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  }

  async verify(user: AuthUser, id: string, dto: any) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, ...tenantScope(user) },
      include: { invoice: { include: { patient: { select: { firstName: true, lastName: true, userId: true } } } }, hospital: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status === PaymentStatus.SUCCESS) return payment;
    if (!payment.gatewayOrderId) throw new BadRequestException('This payment was not initiated with a gateway');
    if (payment.invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('The invoice was cancelled before payment completed');
    }

    let verified = false;
    let gatewayPaymentId: string | null = dto?.gatewayPaymentId ?? null;
    let transactionRef: string | null = null;

    if (payment.method === PaymentMethod.STRIPE) {
      const config = (await this.gatewayConfig('stripe', payment.hospitalId)) as { key: string };
      const intent = await this.gatewayFetch(
        `${STRIPE_API}/payment_intents/${payment.gatewayOrderId}`,
        { method: 'GET', headers: { Authorization: `Bearer ${config.key}` } },
        'Stripe',
      );
      verified = intent.status === 'succeeded';
      gatewayPaymentId = intent.latest_charge ?? intent.id;
      transactionRef = intent.latest_charge ?? intent.id;
      if (!verified) {
        throw new BadRequestException(`Stripe reports this payment as "${intent.status}"`);
      }
    } else {
      const config = (await this.gatewayConfig('razorpay', payment.hospitalId)) as { keyId: string; keySecret: string };
      if (gatewayPaymentId && dto?.signature) {
        const expected = createHmac('sha256', config.keySecret)
          .update(`${payment.gatewayOrderId}|${gatewayPaymentId}`)
          .digest('hex');
        if (!this.safeCompare(expected, dto.signature)) {
          throw new BadRequestException('Payment signature verification failed');
        }
        verified = true;
        transactionRef = gatewayPaymentId;
      } else {
        const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
        const payments = await this.gatewayFetch(
          `${RAZORPAY_API}/orders/${payment.gatewayOrderId}/payments`,
          { method: 'GET', headers: { Authorization: `Basic ${auth}` } },
          'Razorpay',
        );
        const captured = (payments.items ?? []).find((p: any) => ['captured', 'authorized'].includes(p.status));
        if (captured) {
          verified = true;
          gatewayPaymentId = captured.id;
          transactionRef = captured.id;
        }
      }
      if (!verified) throw new BadRequestException('Razorpay has not captured this payment yet');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCESS,
          gatewayPaymentId,
          gatewaySignature: dto?.signature ?? payment.gatewaySignature,
          transactionRef,
          paidAt: new Date(),
          verifiedAt: new Date(),
        },
      });
      await this.billing.recalculate(tx, payment.invoiceId);
      return record;
    });
    await this.afterPaymentSuccess(payment.invoice, updated);
    await this.audit.log({
      userId: user.id,
      hospitalId: payment.hospitalId,
      action: 'UPDATE',
      entity: 'Payment',
      entityId: payment.id,
      description: `Online payment verified for ${payment.invoice.invoiceNumber}`,
    });
    return updated;
  }

  /** Webhook entry point; `rawBody` is the unparsed request body used for signature checks. */
  async handleWebhook(provider: 'stripe' | 'razorpay', headers: Record<string, any>, rawBody: string) {
    if (provider === 'stripe') {
      const config = (await this.gatewayConfig('stripe')) as { webhook: string };
      if (!config.webhook) throw new BadRequestException('Stripe webhook secret is not configured');
      const signature = headers['stripe-signature'];
      if (!this.verifyStripeSignature(rawBody, signature, config.webhook)) {
        throw new BadRequestException('Invalid Stripe webhook signature');
      }
      const event = JSON.parse(rawBody);
      const intent = event?.data?.object;
      if (!intent?.id) return { received: true };
      if (event.type === 'payment_intent.succeeded') {
        await this.markGatewayPaymentSuccess(intent.id, intent.latest_charge ?? intent.id, toNumber(intent.amount_received ?? intent.amount) / 100);
      } else if (event.type === 'payment_intent.payment_failed') {
        await this.markGatewayPaymentFailed(intent.id);
      }
      return { received: true };
    }

    const config = (await this.gatewayConfig('razorpay')) as { webhook: string };
    if (!config.webhook) throw new BadRequestException('Razorpay webhook secret is not configured');
    const signature = headers['x-razorpay-signature'];
    if (!this.verifyRazorpaySignature(rawBody, signature, config.webhook)) {
      throw new BadRequestException('Invalid Razorpay webhook signature');
    }
    const event = JSON.parse(rawBody);
    const entity = event?.payload?.payment?.entity;
    if (!entity?.order_id) return { received: true };
    if (['payment.captured', 'payment.authorized'].includes(event.event)) {
      await this.markGatewayPaymentSuccess(entity.order_id, entity.id, toNumber(entity.amount) / 100);
    } else if (event.event === 'payment.failed') {
      await this.markGatewayPaymentFailed(entity.order_id);
    }
    return { received: true };
  }

  private async markGatewayPaymentSuccess(gatewayOrderId: string, gatewayPaymentId: string, amount?: number) {
    const payment = await this.prisma.payment.findFirst({
      where: { OR: [{ gatewayOrderId }, { gatewayPaymentId }] },
      include: { invoice: { include: { patient: { select: { firstName: true, lastName: true, userId: true } } } } },
    });
    if (!payment) {
      this.logger.warn(`Webhook referenced unknown gateway order ${gatewayOrderId}`);
      return;
    }
    if (payment.status === PaymentStatus.SUCCESS) return;
    if (amount !== undefined && Math.abs(round2(amount) - toNumber(payment.amount)) > 0.01) {
      this.logger.warn(
        `Webhook amount ${amount} does not match ${toNumber(payment.amount)} for payment ${payment.id}`,
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCESS,
          gatewayPaymentId,
          transactionRef: gatewayPaymentId,
          paidAt: new Date(),
          verifiedAt: new Date(),
        },
      });
      await this.billing.recalculate(tx, payment.invoiceId);
      return record;
    });
    await this.afterPaymentSuccess(payment.invoice, updated);
    await this.audit.log({
      userId: null,
      hospitalId: payment.hospitalId,
      action: 'UPDATE',
      entity: 'Payment',
      entityId: payment.id,
      description: `Gateway webhook confirmed payment ${payment.receiptNumber}`,
    });
  }

  private async markGatewayPaymentFailed(gatewayOrderId: string) {
    const payment = await this.prisma.payment.findFirst({ where: { gatewayOrderId } });
    if (!payment || payment.status === PaymentStatus.SUCCESS) return;
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.FAILED },
    });
  }

  async refund(user: AuthUser, id: string, dto: any) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, ...tenantScope(user) },
      include: { invoice: { include: { patient: { select: { firstName: true, lastName: true, userId: true } } } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== PaymentStatus.SUCCESS && payment.status !== PaymentStatus.REFUNDED) {
      throw new BadRequestException('Only successful payments can be refunded');
    }
    const amount = round2(Number(dto.amount));
    const refundable = round2(toNumber(payment.amount) - toNumber(payment.refundedAmount));
    if (amount <= 0 || amount > refundable + 0.01) {
      throw new BadRequestException(`Refundable amount for this payment is ${formatMoney(refundable)}`);
    }

    if (([PaymentMethod.STRIPE, PaymentMethod.RAZORPAY] as PaymentMethod[]).includes(payment.method)) {
      await this.refundAtGateway(payment, amount);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextRefunded = round2(toNumber(payment.refundedAmount) + amount);
      const record = await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: nextRefunded,
          refundReason: dto.reason,
          status: nextRefunded >= toNumber(payment.amount) - 0.01 ? PaymentStatus.REFUNDED : PaymentStatus.SUCCESS,
        },
      });
      await this.billing.recalculate(tx, payment.invoiceId);
      return record;
    });

    if (payment.invoice.patient.userId) {
      await this.notifications.create({
        userId: payment.invoice.patient.userId,
        hospitalId: payment.hospitalId,
        type: 'PAYMENT_RECEIVED',
        severity: 'INFO',
        title: 'Refund processed',
        message: `${formatMoney(amount)} has been refunded for invoice ${payment.invoice.invoiceNumber}.`,
        link: `/billing?tab=invoices&invoice=${payment.invoiceId}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: payment.hospitalId,
      action: 'REFUND',
      entity: 'Payment',
      entityId: payment.id,
      description: `Refund of ${formatMoney(amount)} processed for ${payment.receiptNumber}`,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  private async refundAtGateway(payment: { hospitalId: string; gatewayPaymentId: string | null; gatewayOrderId: string | null; method: PaymentMethod }, amount: number) {
    if (payment.method === PaymentMethod.STRIPE) {
      const config = (await this.gatewayConfig('stripe', payment.hospitalId)) as { key: string };
      const reference = payment.gatewayPaymentId ?? payment.gatewayOrderId;
      if (!reference) throw new BadRequestException('Missing Stripe reference for this payment');
      const body = new URLSearchParams();
      body.set('payment_intent', payment.gatewayOrderId!);
      body.set('amount', String(Math.round(amount * 100)));
      await this.gatewayFetch(
        `${STRIPE_API}/refunds`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        },
        'Stripe',
      );
      return;
    }
    const config = (await this.gatewayConfig('razorpay', payment.hospitalId)) as { keyId: string; keySecret: string };
    if (!payment.gatewayPaymentId) throw new BadRequestException('Missing Razorpay payment reference');
    const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
    await this.gatewayFetch(
      `${RAZORPAY_API}/payments/${payment.gatewayPaymentId}/refund`,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(amount * 100), notes: { reason: 'Refund issued by hospital' } }),
      },
      'Razorpay',
    );
  }

  async receiptPdf(user: AuthUser, id: string): Promise<{ bytes: Uint8Array; code: string }> {
    const payment = await this.get(user, id);
    const hospital = payment.invoice.hospital;
    const currency = hospital.currency || 'INR';
    const bytes = await this.pdf.renderCached(`rcpt:${id}`, {
      title: 'Payment Receipt',
      subtitle: payment.receiptNumber,
      hospital: {
        name: hospital.name,
        line1: hospital.line1,
        city: hospital.city,
        state: hospital.state,
        phone: hospital.phone,
        email: hospital.email,
        code: hospital.code,
      },
      meta: [
        ['Receipt No', payment.receiptNumber],
        ['Date', formatDateLong(payment.paidAt ?? payment.createdAt)],
        ['Patient', `${payment.invoice.patient.firstName} ${payment.invoice.patient.lastName}`],
        ['Patient ID', payment.invoice.patient.patientCode],
        ['Invoice', payment.invoice.invoiceNumber],
        ['Method', payment.method],
        ['Status', payment.status],
        ['Reference', payment.transactionRef ?? '-'],
      ],
      sections: [
        {
          heading: 'Amount',
          table: {
            headers: ['Description', 'Amount'],
            rows: [
              [`Payment against invoice ${payment.invoice.invoiceNumber}`, formatMoney(toNumber(payment.amount), currency)],
              ['Refunded', formatMoney(toNumber(payment.refundedAmount), currency)],
              ['Net received', formatMoney(toNumber(payment.amount) - toNumber(payment.refundedAmount), currency)],
            ],
            widths: [70, 30],
          },
        },
        ...(payment.notes ? [{ heading: 'Notes', lines: [payment.notes] }] : []),
        ...(payment.refundReason ? [{ heading: 'Refund reason', lines: [payment.refundReason] }] : []),
      ],
      footerNote: `Receipt ${payment.receiptNumber} | ${hospital.name}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: payment.hospitalId,
      action: 'EXPORT',
      entity: 'Payment',
      entityId: id,
      description: `Receipt ${payment.receiptNumber} downloaded`,
    });
    return { bytes, code: payment.receiptNumber };
  }

  async gatewayStatus(user: AuthUser) {
    const mode = process.env.NODE_ENV === 'production' ? 'live' : 'test';
    const hospitalId = user.hospitalId;
    let stripe = Boolean(this.config.get<string>('STRIPE_SECRET_KEY'));
    let razorpay = Boolean(this.config.get<string>('RAZORPAY_KEY_ID'));
    let razorpayKeyId = this.config.get<string>('RAZORPAY_KEY_ID') || '';
    if (hospitalId) {
      const stripeConfig = await this.settings.credentialsFor(hospitalId, 'stripe');
      const razorpayConfig = (await this.settings.credentialsFor(hospitalId, 'razorpay')) as
        | { keyId?: string; keySecret?: string }
        | null;
      if (stripeConfig) stripe = true;
      if (razorpayConfig?.keySecret) {
        razorpay = true;
        razorpayKeyId = razorpayConfig.keyId ?? '';
      }
    }
    return { stripe, razorpay, razorpayKeyId, mode };
  }
}
