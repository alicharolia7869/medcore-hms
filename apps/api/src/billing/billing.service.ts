import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PdfService, formatDateLong, formatMoney } from '../pdf/pdf.service';
import { LaboratoryService } from '../laboratory/laboratory.service';
import { PharmacyService } from '../pharmacy/pharmacy.service';
import { AuthUser } from '../common/types';
import {
  dateRange,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  round2,
  settingsOf,
  tenantScope,
  toNumber,
} from '../common/utils';

export interface InvoiceLine {
  description: string;
  category: 'CONSULTATION' | 'LABORATORY' | 'PHARMACY' | 'ROOM' | 'PROCEDURE' | 'OTHER';
  quantity: number;
  unitPrice: number;
  referenceId?: string | null;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdf: PdfService,
    private readonly laboratory: LaboratoryService,
    private readonly pharmacy: PharmacyService,
  ) {}

  private scopedWhere(user: AuthUser, query: Record<string, string | undefined>): Prisma.InvoiceWhereInput {
    const where: Prisma.InvoiceWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked');
      where.patientId = user.patientId;
    } else if (query.patientId) {
      where.patientId = query.patientId;
    }
    if (query.status) where.status = query.status as InvoiceStatus;
    if (query.from || query.to) where.issuedAt = dateRange(query.from, query.to);
    if (query.overdue === 'true') {
      where.status = { in: [InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID] };
      where.balanceDue = { gt: 0 };
      where.dueDate = { lt: new Date() };
    }
    if (query.search) {
      where.OR = [
        { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }
    return where;
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        include: {
          patient: { select: { id: true, patientCode: true, firstName: true, lastName: true, phone: true } },
          items: true,
          payments: { where: { status: 'SUCCESS' }, select: { id: true, amount: true, method: true, paidAt: true } },
        },
        orderBy: { issuedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, ...this.scopedWhere(user, {}) },
      include: {
        patient: { include: { address: true } },
        hospital: true,
        appointment: {
          include: {
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
            department: { select: { name: true } },
          },
        },
        items: true,
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  private async nextInvoiceNumber(hospitalId: string): Promise<string> {
    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { code: true, settings: true },
    });
    const prefix = settingsOf(hospital.settings).invoicePrefix || 'INV';
    const count = await this.prisma.invoice.count({ where: { hospitalId } });
    return `${prefix}-${hospital.code}-${String(count + 1).padStart(5, '0')}`;
  }

  private computeTotals(items: InvoiceLine[], discountAmount: number, taxPercent: number, taxAmount?: number) {
    const subtotal = round2(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
    if (discountAmount > subtotal) {
      throw new BadRequestException('Discount cannot exceed the invoice subtotal');
    }
    const taxable = round2(subtotal - discountAmount);
    const tax = taxAmount !== undefined ? round2(taxAmount) : round2((taxable * taxPercent) / 100);
    const total = round2(taxable + tax);
    return { subtotal, taxAmount: tax, total };
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    return this.createInvoice(user, hospitalId, dto.patientId, {
      items: dto.items,
      appointmentId: dto.appointmentId,
      discountAmount: Number(dto.discountAmount ?? 0),
      taxPercent: Number(dto.taxPercent ?? 0),
      taxAmount: dto.taxAmount !== undefined ? Number(dto.taxAmount) : undefined,
      notes: dto.notes,
      dueDate: dto.dueDate,
      status: dto.status ?? InvoiceStatus.PENDING,
    });
  }

  private async createInvoice(
    user: AuthUser,
    hospitalId: string,
    patientId: string,
    options: {
      items: InvoiceLine[];
      appointmentId?: string | null;
      discountAmount?: number;
      taxPercent?: number;
      taxAmount?: number;
      notes?: string | null;
      dueDate?: Date | null;
      status?: InvoiceStatus;
    },
  ) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, hospitalId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, userId: true },
    });
    if (!patient) throw new BadRequestException('Patient not found in this hospital');

    if (options.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { id: options.appointmentId, hospitalId, patientId: patient.id },
      });
      if (!appointment) throw new BadRequestException('Appointment does not belong to this patient');
    }

    const items = options.items
      .map((item) => ({
        description: item.description,
        category: item.category,
        quantity: Math.max(1, Math.round(Number(item.quantity))),
        unitPrice: round2(Number(item.unitPrice)),
        referenceId: item.referenceId ?? null,
      }))
      .filter((item) => item.unitPrice >= 0);
    if (items.length === 0) throw new BadRequestException('At least one billable item is required');

    const totals = this.computeTotals(
      items,
      options.discountAmount ?? 0,
      options.taxPercent ?? 0,
      options.taxAmount,
    );

    let invoice: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        invoice = await this.prisma.invoice.create({
          data: {
            hospitalId,
            invoiceNumber: await this.nextInvoiceNumber(hospitalId),
            patientId: patient.id,
            appointmentId: options.appointmentId || null,
            status: options.status ?? InvoiceStatus.PENDING,
            subtotal: totals.subtotal,
            taxAmount: totals.taxAmount,
            discountAmount: options.discountAmount ?? 0,
            totalAmount: totals.total,
            paidAmount: 0,
            balanceDue: totals.total,
            notes: options.notes,
            dueDate: options.dueDate ?? null,
            createdById: user.id,
            items: {
              create: items.map((item) => ({
                description: item.description,
                category: item.category,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                amount: round2(item.quantity * item.unitPrice),
                referenceId: item.referenceId,
              })),
            },
          },
          include: { items: true, patient: { select: { id: true, firstName: true, lastName: true, userId: true } } },
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    if (invoice.status !== InvoiceStatus.DRAFT) {
      if (patient.userId) {
        await this.notifications.create({
          userId: patient.userId,
          hospitalId,
          type: 'INVOICE_GENERATED',
          severity: 'INFO',
          title: 'New invoice',
          message: `Invoice ${invoice.invoiceNumber} for ${formatMoney(totals.total)} has been generated.`,
          link: `/billing?tab=invoices&invoice=${invoice.id}`,
        });
      }
      await this.notifications.notifyRoles(hospitalId, [Role.ACCOUNTANT], {
        type: 'INVOICE_GENERATED',
        severity: 'INFO',
        title: 'Invoice generated',
        message: `${invoice.invoiceNumber} — ${patient.firstName} ${patient.lastName} — ${formatMoney(totals.total)}.`,
        link: `/billing?tab=invoices&invoice=${invoice.id}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Invoice',
      entityId: invoice.id,
      description: `Invoice ${invoice.invoiceNumber} created for ${formatMoney(totals.total)}`,
      metadata: { items: items.length },
    });
    return invoice;
  }

  async createFromAppointment(user: AuthUser, dto: any) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: dto.appointmentId, ...tenantScope(user) },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } }, department: true } },
        labOrders: { include: { results: { include: { labTest: true } } } },
        prescriptions: { include: { items: true } },
        invoices: true,
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (appointment.invoices.some((inv) => inv.status !== InvoiceStatus.CANCELLED)) {
      throw new ConflictException('An active invoice already exists for this appointment');
    }

    const items: InvoiceLine[] = [];
    if (toNumber(appointment.fee) > 0) {
      items.push({
        description: `Consultation — Dr. ${appointment.doctor.user.firstName} ${appointment.doctor.user.lastName}`,
        category: 'CONSULTATION',
        quantity: 1,
        unitPrice: toNumber(appointment.fee),
        referenceId: appointment.id,
      });
    }
    if (dto.includeLab !== false) {
      for (const order of appointment.labOrders) {
        const billable = await this.laboratory.billableItems(appointment.hospitalId, order.id);
        items.push(...billable.items.map((i) => ({ ...i, category: 'LABORATORY' as const })));
      }
    }
    if (dto.includePharmacy !== false) {
      for (const prescription of appointment.prescriptions) {
        const billable = await this.pharmacy.billableItems(appointment.hospitalId, prescription.id);
        items.push(...billable.items.map((i) => ({ ...i, category: 'PHARMACY' as const })));
      }
    }
    if (items.length === 0) {
      throw new BadRequestException('No billable services found for this appointment');
    }
    return this.createInvoice(user, appointment.hospitalId, appointment.patientId, {
      items,
      appointmentId: appointment.id,
      discountAmount: Number(dto.discountAmount ?? 0),
      taxPercent: Number(dto.taxPercent ?? 0),
      notes: dto.notes,
    });
  }

  async createFromLabOrder(user: AuthUser, dto: any) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id: dto.labOrderId, ...tenantScope(user) },
      select: { id: true, hospitalId: true, patientId: true, orderCode: true },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    const billable = await this.laboratory.billableItems(order.hospitalId, order.id);
    if (billable.items.length === 0) throw new BadRequestException('This lab order has no billable tests');
    return this.createInvoice(user, order.hospitalId, billable.patientId, {
      items: billable.items.map((i) => ({ ...i, category: 'LABORATORY' as const })),
      discountAmount: Number(dto.discountAmount ?? 0),
      taxPercent: Number(dto.taxPercent ?? 0),
      notes: `Laboratory order ${order.orderCode}`,
    });
  }

  async createFromPrescription(user: AuthUser, dto: any) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: dto.prescriptionId, ...tenantScope(user) },
      select: { id: true, hospitalId: true, patientId: true, prescriptionCode: true },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    const billable = await this.pharmacy.billableItems(prescription.hospitalId, prescription.id);
    if (billable.items.length === 0) throw new BadRequestException('This prescription has no billable items');
    return this.createInvoice(user, prescription.hospitalId, billable.patientId, {
      items: billable.items.map((i) => ({ ...i, category: 'PHARMACY' as const })),
      discountAmount: Number(dto.discountAmount ?? 0),
      taxPercent: Number(dto.taxPercent ?? 0),
      notes: `Prescription ${prescription.prescriptionCode}`,
    });
  }

  async update(user: AuthUser, id: string, dto: any) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, ...tenantScope(user) },
      include: { items: true, payments: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (([InvoiceStatus.CANCELLED, InvoiceStatus.REFUNDED] as InvoiceStatus[]).includes(invoice.status)) {
      throw new BadRequestException('Cancelled or refunded invoices cannot be edited');
    }
    if (invoice.payments.some((p) => p.status === 'SUCCESS')) {
      throw new BadRequestException('Invoices with recorded payments cannot be edited');
    }

    const items: InvoiceLine[] = dto.items ?? invoice.items.map((i) => ({
      description: i.description,
      category: i.category as InvoiceLine['category'],
      quantity: i.quantity,
      unitPrice: toNumber(i.unitPrice),
      referenceId: i.referenceId,
    }));

    const discount = dto.discountAmount !== undefined ? Number(dto.discountAmount) : toNumber(invoice.discountAmount);
    const taxPercent =
      dto.taxAmount !== undefined
        ? 0
        : dto.taxPercent !== undefined
          ? Number(dto.taxPercent)
          : toNumber(invoice.subtotal) > 0
            ? round2((toNumber(invoice.taxAmount) / Math.max(1, toNumber(invoice.subtotal) - toNumber(invoice.discountAmount))) * 100)
            : 0;
    const taxAmount = dto.taxAmount !== undefined ? Number(dto.taxAmount) : undefined;
    const totals = this.computeTotals(items, discount, taxPercent, taxAmount);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
        await tx.invoiceItem.createMany({
          data: items.map((item) => ({
            invoiceId: id,
            description: item.description,
            category: item.category,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: round2(item.quantity * item.unitPrice),
            referenceId: item.referenceId ?? null,
          })),
        });
      }
      return tx.invoice.update({
        where: { id },
        data: {
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: discount,
          totalAmount: totals.total,
          balanceDue: totals.total,
          notes: dto.notes !== undefined ? dto.notes : invoice.notes,
          dueDate: dto.dueDate !== undefined ? dto.dueDate : invoice.dueDate,
          status: dto.status ?? invoice.status,
        },
        include: { items: true },
      });
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: invoice.hospitalId,
      action: 'UPDATE',
      entity: 'Invoice',
      entityId: id,
      description: `Invoice ${invoice.invoiceNumber} updated`,
      metadata: { changed: Object.keys(dto) },
    });
    return updated;
  }

  async cancel(user: AuthUser, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, ...tenantScope(user) },
      include: { payments: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === InvoiceStatus.CANCELLED) return invoice;
    if (invoice.payments.some((p) => p.status === 'SUCCESS' && toNumber(p.amount) - toNumber(p.refundedAmount) > 0)) {
      throw new BadRequestException('Refund the recorded payments before cancelling this invoice');
    }
    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.CANCELLED, balanceDue: 0 },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: invoice.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'Invoice',
      entityId: id,
      description: `Invoice ${invoice.invoiceNumber} cancelled`,
    });
    return updated;
  }

  /** Recomputes paid amount, balance and status from successful payments. */
  async recalculate(tx: Prisma.TransactionClient | PrismaService, invoiceId: string) {
    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { payments: true },
    });
    if (invoice.status === InvoiceStatus.CANCELLED) return invoice;
    const active = invoice.payments.filter((p) => ['SUCCESS', 'REFUNDED'].includes(p.status));
    const netPaid = round2(
      active.reduce((sum, p) => sum + toNumber(p.amount) - toNumber(p.refundedAmount), 0),
    );
    const total = toNumber(invoice.totalAmount);
    const fullyRefunded =
      netPaid <= 0 && active.some((p) => toNumber(p.refundedAmount) > 0) && total > 0;
    const status = fullyRefunded
      ? InvoiceStatus.REFUNDED
      : netPaid >= total && total > 0
        ? InvoiceStatus.PAID
        : netPaid > 0
          ? InvoiceStatus.PARTIALLY_PAID
          : invoice.status === InvoiceStatus.DRAFT
            ? InvoiceStatus.DRAFT
            : InvoiceStatus.PENDING;
    return tx.invoice.update({
      where: { id: invoiceId },
      data: {
        paidAmount: Math.max(0, netPaid),
        balanceDue: Math.max(0, round2(total - netPaid)),
        status,
      },
      include: { items: true, payments: true },
    });
  }

  async invoicePdf(user: AuthUser, id: string): Promise<{ bytes: Uint8Array; code: string }> {
    const invoice = await this.get(user, id);
    const currency = invoice.hospital.currency || 'INR';
    const bytes = await this.pdf.renderCached(`inv:${id}`, {
      title: 'Invoice',
      subtitle: invoice.invoiceNumber,
      hospital: {
        name: invoice.hospital.name,
        line1: invoice.hospital.line1,
        city: invoice.hospital.city,
        state: invoice.hospital.state,
        phone: invoice.hospital.phone,
        email: invoice.hospital.email,
        code: invoice.hospital.code,
      },
      meta: [
        ['Invoice No', invoice.invoiceNumber],
        ['Issued', formatDateLong(invoice.issuedAt)],
        ['Patient', `${invoice.patient.firstName} ${invoice.patient.lastName}`],
        ['Patient ID', invoice.patient.patientCode],
        ['Phone', invoice.patient.phone],
        ['Due date', formatDateLong(invoice.dueDate)],
        ['Status', invoice.status.replace(/_/g, ' ')],
        ['Appointment', invoice.appointment ? formatDateLong(invoice.appointment.scheduledAt) : '-'],
      ],
      sections: [
        {
          heading: 'Line items',
          table: {
            headers: ['Description', 'Category', 'Qty', 'Unit price', 'Amount'],
            rows: invoice.items.map((item) => [
              item.description,
              item.category,
              String(item.quantity),
              formatMoney(toNumber(item.unitPrice), currency),
              formatMoney(toNumber(item.amount), currency),
            ]),
            widths: [38, 14, 8, 20, 20],
          },
        },
        {
          heading: 'Summary',
          table: {
            headers: ['Description', 'Amount'],
            rows: [
              ['Subtotal', formatMoney(toNumber(invoice.subtotal), currency)],
              ['Discount', `- ${formatMoney(toNumber(invoice.discountAmount), currency)}`],
              ['Tax', formatMoney(toNumber(invoice.taxAmount), currency)],
              ['Total', formatMoney(toNumber(invoice.totalAmount), currency)],
              ['Paid', formatMoney(toNumber(invoice.paidAmount), currency)],
              ['Balance due', formatMoney(toNumber(invoice.balanceDue), currency)],
            ],
            widths: [60, 40],
          },
        },
        ...(invoice.payments.length
          ? [
              {
                heading: 'Payments',
                table: {
                  headers: ['Receipt', 'Method', 'Amount', 'Status', 'Date'],
                  rows: invoice.payments.map((p) => [
                    p.receiptNumber,
                    p.method,
                    formatMoney(toNumber(p.amount), currency),
                    p.status,
                    formatDateLong(p.paidAt ?? p.createdAt),
                  ]),
                  widths: [24, 18, 20, 16, 22],
                },
              },
            ]
          : []),
        ...(invoice.notes ? [{ heading: 'Notes', lines: [invoice.notes] }] : []),
        {
          heading: 'Amount due',
          lines: [`Please pay ${formatMoney(toNumber(invoice.balanceDue), currency)} on or before ${formatDateLong(invoice.dueDate)}.`],
        },
      ],
      footerNote: `Invoice ${invoice.invoiceNumber} | ${invoice.hospital.name}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: invoice.hospitalId,
      action: 'EXPORT',
      entity: 'Invoice',
      entityId: id,
      description: `Invoice ${invoice.invoiceNumber} PDF downloaded`,
    });
    return { bytes, code: invoice.invoiceNumber };
  }

  async summary(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const monthStart = new Date(start.getFullYear(), start.getMonth(), 1);

    const [invoices, payments] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where: scope,
        select: {
          status: true,
          totalAmount: true,
          paidAmount: true,
          balanceDue: true,
          issuedAt: true,
          dueDate: true,
        },
      }),
      this.prisma.payment.findMany({
        where: { ...scope, status: { in: ['SUCCESS', 'REFUNDED'] } },
        select: { amount: true, refundedAmount: true, method: true, paidAt: true, createdAt: true },
      }),
    ]);

    const net = (p: { amount: any; refundedAmount: any }) => toNumber(p.amount) - toNumber(p.refundedAmount);
    const todayRevenue = payments
      .filter((p) => (p.paidAt ?? p.createdAt) >= start)
      .reduce((sum, p) => sum + net(p), 0);
    const monthRevenue = payments
      .filter((p) => (p.paidAt ?? p.createdAt) >= monthStart)
      .reduce((sum, p) => sum + net(p), 0);
    const byMethod: Record<string, number> = {};
    for (const payment of payments) {
      byMethod[payment.method] = round2((byMethod[payment.method] ?? 0) + net(payment));
    }
    const outstanding = invoices
      .filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status))
      .reduce((sum, i) => sum + toNumber(i.balanceDue), 0);
    const overdue = invoices.filter(
      (i) =>
        ['PENDING', 'PARTIALLY_PAID'].includes(i.status) &&
        i.dueDate &&
        i.dueDate < start &&
        toNumber(i.balanceDue) > 0,
    );

    return {
      todayRevenue: round2(todayRevenue),
      monthRevenue: round2(monthRevenue),
      totalBilled: round2(invoices.reduce((sum, i) => sum + toNumber(i.totalAmount), 0)),
      totalCollected: round2(invoices.reduce((sum, i) => sum + toNumber(i.paidAmount), 0)),
      outstanding: round2(outstanding),
      overdueAmount: round2(overdue.reduce((sum, i) => sum + toNumber(i.balanceDue), 0)),
      overdueCount: overdue.length,
      pendingCount: invoices.filter((i) => i.status === 'PENDING').length,
      partiallyPaidCount: invoices.filter((i) => i.status === 'PARTIALLY_PAID').length,
      paidCount: invoices.filter((i) => i.status === 'PAID').length,
      cancelledCount: invoices.filter((i) => i.status === 'CANCELLED').length,
      invoiceCount: invoices.length,
      byMethod,
    };
  }

  async exportCsv(user: AuthUser, query: Record<string, string | undefined>): Promise<string> {
    const where = this.scopedWhere(user, query);
    const invoices = await this.prisma.invoice.findMany({
      where,
      include: {
        patient: { select: { patientCode: true, firstName: true, lastName: true, phone: true } },
      },
      orderBy: { issuedAt: 'desc' },
      take: 5000,
    });
    const header = [
      'Invoice Number',
      'Issued',
      'Patient Code',
      'Patient Name',
      'Phone',
      'Status',
      'Subtotal',
      'Discount',
      'Tax',
      'Total',
      'Paid',
      'Balance',
      'Due Date',
    ];
    const escape = (value: unknown) => {
      const text = String(value ?? '').replace(/"/g, '""');
      return /[",\n]/.test(text) ? `"${text}"` : text;
    };
    const rows = invoices.map((invoice) => [
      invoice.invoiceNumber,
      invoice.issuedAt.toISOString().slice(0, 10),
      invoice.patient.patientCode,
      `${invoice.patient.firstName} ${invoice.patient.lastName}`,
      invoice.patient.phone ?? '',
      invoice.status,
      toNumber(invoice.subtotal).toFixed(2),
      toNumber(invoice.discountAmount).toFixed(2),
      toNumber(invoice.taxAmount).toFixed(2),
      toNumber(invoice.totalAmount).toFixed(2),
      toNumber(invoice.paidAmount).toFixed(2),
      toNumber(invoice.balanceDue).toFixed(2),
      invoice.dueDate ? invoice.dueDate.toISOString().slice(0, 10) : '',
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: user.hospitalId,
      action: 'EXPORT',
      entity: 'Invoice',
      description: `Invoice list exported (${rows.length} rows)`,
    });
    return [header, ...rows].map((row) => row.map(escape).join(',')).join('\n');
  }
}
