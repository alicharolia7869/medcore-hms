import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LabOrderStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PdfService, formatDateLong, formatMoney } from '../pdf/pdf.service';
import { AuthUser } from '../common/types';
import {
  dateRange,
  generateCode,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  tenantScope,
  toNumber,
} from '../common/utils';

const ALLOWED_TRANSITIONS: Record<LabOrderStatus, LabOrderStatus[]> = {
  ORDERED: ['SAMPLE_COLLECTED', 'CANCELLED'],
  SAMPLE_COLLECTED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['RESULT_READY', 'CANCELLED'],
  RESULT_READY: ['APPROVED', 'PROCESSING'],
  APPROVED: [],
  CANCELLED: [],
};

@Injectable()
export class LaboratoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdf: PdfService,
  ) {}

  // -------------------------------------------------------------------------
  // Test catalogue
  // -------------------------------------------------------------------------

  async listTests(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.LabTestWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { category: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.category) where.category = { equals: query.category, mode: 'insensitive' };
    if (query.isActive === 'false') where.isActive = false;
    else if (query.isActive === 'true') where.isActive = true;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.labTest.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.labTest.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async testOptions(user: AuthUser, search?: string) {
    const tests = await this.prisma.labTest.findMany({
      where: {
        ...tenantScope(user),
        isActive: true,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
                { category: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 100,
    });
    const categories = [...new Set(tests.map((t) => t.category).filter(Boolean))] as string[];
    return { tests, categories };
  }

  async createTest(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const test = await this.prisma.labTest.create({
      data: {
        hospitalId,
        code: dto.code?.toUpperCase() || generateCode('LAB', 5),
        name: dto.name,
        category: dto.category,
        description: dto.description,
        sampleType: dto.sampleType || 'Blood',
        unit: dto.unit,
        referenceRange: dto.referenceRange,
        price: dto.price ?? 0,
        turnaroundHours: dto.turnaroundHours ?? 24,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'LabTest',
      entityId: test.id,
      description: `Lab test ${test.name} added to catalogue`,
    });
    return test;
  }

  async updateTest(user: AuthUser, id: string, dto: any) {
    const existing = await this.prisma.labTest.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!existing) throw new NotFoundException('Lab test not found');
    const updated = await this.prisma.labTest.update({
      where: { id },
      data: {
        code: dto.code?.toUpperCase(),
        name: dto.name,
        category: dto.category,
        description: dto.description,
        sampleType: dto.sampleType,
        unit: dto.unit,
        referenceRange: dto.referenceRange,
        price: dto.price,
        turnaroundHours: dto.turnaroundHours,
        isActive: dto.isActive,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'UPDATE',
      entity: 'LabTest',
      entityId: id,
      description: `Lab test ${updated.name} updated`,
    });
    return updated;
  }

  async archiveTest(user: AuthUser, id: string) {
    const existing = await this.prisma.labTest.findFirst({ where: { id, ...tenantScope(user) } });
    if (!existing) throw new NotFoundException('Lab test not found');
    await this.prisma.labTest.update({ where: { id }, data: { isActive: false } });
    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'DELETE',
      entity: 'LabTest',
      entityId: id,
      description: `Lab test ${existing.name} deactivated`,
    });
    return { success: true };
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  private scopedOrders(user: AuthUser, query: Record<string, string | undefined>): Prisma.LabOrderWhereInput {
    const where: Prisma.LabOrderWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked');
      where.patientId = user.patientId;
    } else if (user.role === Role.DOCTOR && !query.all) {
      if (!user.doctorId) throw new ForbiddenException('No doctor profile linked');
      where.doctorId = user.doctorId;
    } else if (query.doctorId) {
      where.doctorId = query.doctorId;
    }
    if (user.role !== Role.PATIENT && query.patientId) where.patientId = query.patientId;
    if (query.status) where.status = query.status as LabOrderStatus;
    if (query.priority) where.priority = query.priority as any;
    if (query.from || query.to) where.orderedAt = dateRange(query.from, query.to);
    if (query.search) {
      where.OR = [
        { orderCode: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: query.search, mode: 'insensitive' } } },
        { results: { some: { labTest: { name: { contains: query.search, mode: 'insensitive' } } } } },
      ];
    }
    return where;
  }

  async listOrders(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedOrders(user, query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.labOrder.findMany({
        where,
        include: {
          patient: {
            select: { id: true, patientCode: true, firstName: true, lastName: true, dateOfBirth: true, gender: true, phone: true },
          },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          results: { include: { labTest: { select: { id: true, name: true, code: true, unit: true, price: true } } } },
        },
        orderBy: [{ priority: 'desc' }, { orderedAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.labOrder.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async getOrder(user: AuthUser, id: string) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, ...this.scopedOrders(user, {}) },
      include: {
        patient: { include: { address: true } },
        doctor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, phone: true } },
            department: true,
          },
        },
        hospital: true,
        appointment: { select: { id: true, scheduledAt: true, status: true } },
        results: {
          include: {
            labTest: true,
          },
          orderBy: { labTest: { name: 'asc' } },
        },
      },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    return order;
  }

  async createOrder(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, hospitalId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!patient) throw new BadRequestException('Patient not found in this hospital');

    const doctorId = user.doctorId ?? dto.doctorId;
    if (!doctorId) throw new BadRequestException('A referring doctor is required');
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, hospitalId, isActive: true },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    if (!doctor) throw new BadRequestException('Referring doctor not found in this hospital');

    if (dto.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { id: dto.appointmentId, hospitalId, patientId: patient.id },
      });
      if (!appointment) throw new BadRequestException('Appointment does not belong to this patient');
    }

    const tests = await this.prisma.labTest.findMany({
      where: { id: { in: dto.testIds }, hospitalId, isActive: true },
    });
    if (tests.length !== new Set(dto.testIds).size) {
      throw new BadRequestException('One or more selected tests are unavailable');
    }

    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { code: true },
    });

    let order: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        order = await this.prisma.labOrder.create({
          data: {
            hospitalId,
            orderCode: generateCode(`LAB-${hospital.code}`, 6),
            patientId: patient.id,
            doctorId: doctor.id,
            appointmentId: dto.appointmentId || null,
            priority: dto.priority ?? 'ROUTINE',
            notes: dto.notes,
            technicianId: user.role === Role.LAB_TECHNICIAN ? user.id : null,
            results: {
              create: tests.map((test) => ({
                labTestId: test.id,
                unit: test.unit,
                referenceRange: test.referenceRange,
              })),
            },
          },
          include: {
            results: { include: { labTest: true } },
            patient: { select: { id: true, firstName: true, lastName: true, userId: true } },
          },
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    await this.notifications.notifyRoles(hospitalId, [Role.LAB_TECHNICIAN], {
      type: 'SYSTEM',
      severity: dto.priority === 'STAT' ? 'WARNING' : 'INFO',
      title: `${dto.priority === 'STAT' ? 'STAT ' : ''}Lab order received`,
      message: `${patient.firstName} ${patient.lastName}: ${tests.length} test(s) ordered by Dr. ${doctor.user.lastName}.`,
      link: `/laboratory?tab=orders&order=${order.id}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'LabOrder',
      entityId: order.id,
      description: `Lab order ${order.orderCode} created (${tests.length} test(s))`,
    });
    return order;
  }

  async updateOrder(user: AuthUser, id: string, dto: any) {
    const order = await this.prisma.labOrder.findFirst({ where: { id, ...tenantScope(user) } });
    if (!order) throw new NotFoundException('Lab order not found');
    if (([LabOrderStatus.APPROVED, LabOrderStatus.CANCELLED] as LabOrderStatus[]).includes(order.status)) {
      throw new BadRequestException('Completed orders cannot be modified');
    }
    if (dto.technicianId) {
      const technician = await this.prisma.user.findFirst({
        where: { id: dto.technicianId, hospitalId: order.hospitalId, role: Role.LAB_TECHNICIAN },
      });
      if (!technician) throw new BadRequestException('Technician not found in this hospital');
    }
    const updated = await this.prisma.labOrder.update({
      where: { id },
      data: { priority: dto.priority, notes: dto.notes, technicianId: dto.technicianId },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: order.hospitalId,
      action: 'UPDATE',
      entity: 'LabOrder',
      entityId: id,
      description: `Lab order ${order.orderCode} updated`,
      metadata: { changed: Object.keys(dto) },
    });
    return updated;
  }

  async changeStatus(user: AuthUser, id: string, dto: any) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, ...tenantScope(user) },
      include: {
        results: true,
        patient: { select: { userId: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { id: true } } } },
      },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    const next = dto.status as LabOrderStatus;
    if (!ALLOWED_TRANSITIONS[order.status].includes(next)) {
      throw new BadRequestException(`Cannot move a ${order.status.toLowerCase()} order to ${next.toLowerCase()}`);
    }
    if (next === LabOrderStatus.RESULT_READY && order.results.some((r) => !r.resultValue)) {
      throw new BadRequestException('Record all results before marking the order complete');
    }
    if (next === LabOrderStatus.APPROVED && user.role === Role.LAB_TECHNICIAN) {
      throw new ForbiddenException('Results must be approved by a doctor or hospital administrator');
    }

    const now = new Date();
    const updated = await this.prisma.labOrder.update({
      where: { id },
      data: {
        status: next,
        notes: dto.notes ?? order.notes,
        technicianId: order.technicianId ?? (user.role === Role.LAB_TECHNICIAN ? user.id : null),
        ...(next === LabOrderStatus.SAMPLE_COLLECTED ? { sampleCollectedAt: now } : {}),
        ...(next === LabOrderStatus.PROCESSING ? { processingAt: order.processingAt ?? now } : {}),
        ...(next === LabOrderStatus.RESULT_READY ? { resultReadyAt: now } : {}),
        ...(next === LabOrderStatus.APPROVED ? { approvedAt: now, approvedById: user.id } : {}),
      },
      include: { results: { include: { labTest: true } } },
    });

    if (next === LabOrderStatus.APPROVED) {
      if (order.patient.userId) {
        await this.notifications.create({
          userId: order.patient.userId,
          hospitalId: order.hospitalId,
          type: 'LAB_RESULT_READY',
          severity: 'SUCCESS',
          title: 'Lab report ready',
          message: `Your lab report ${order.orderCode} has been approved and is available to download.`,
          link: `/laboratory?tab=orders&order=${order.id}`,
        });
      }
      await this.notifications.create({
        userId: order.doctor.user.id,
        hospitalId: order.hospitalId,
        type: 'LAB_RESULT_READY',
        severity: 'INFO',
        title: 'Lab report approved',
        message: `${order.patient.firstName} ${order.patient.lastName} — ${order.orderCode}.`,
        link: `/laboratory?tab=orders&order=${order.id}`,
      });
    } else if (next === LabOrderStatus.RESULT_READY) {
      await this.notifications.create({
        userId: order.doctor.user.id,
        hospitalId: order.hospitalId,
        type: 'LAB_RESULT_READY',
        severity: 'INFO',
        title: 'Lab results awaiting approval',
        message: `${order.patient.firstName} ${order.patient.lastName} — ${order.orderCode}.`,
        link: `/laboratory?tab=orders&order=${order.id}`,
      });
    }

    await this.audit.log({
      userId: user.id,
      hospitalId: order.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'LabOrder',
      entityId: id,
      description: `Lab order ${order.orderCode}: ${order.status} -> ${next}`,
    });
    return updated;
  }

  async enterResults(user: AuthUser, id: string, dto: any) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, ...tenantScope(user) },
      include: { results: true, patient: { select: { firstName: true, lastName: true } } },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    if (([LabOrderStatus.APPROVED, LabOrderStatus.CANCELLED] as LabOrderStatus[]).includes(order.status)) {
      throw new BadRequestException('This order is closed and cannot accept results');
    }
    if (order.status === LabOrderStatus.ORDERED) {
      throw new BadRequestException('Collect the sample before recording results');
    }

    const resultMap = new Map(order.results.map((r) => [r.labTestId, r]));
    for (const line of dto.results) {
      if (!resultMap.has(line.labTestId)) {
        throw new BadRequestException('Result references a test that is not part of this order');
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      for (const line of dto.results) {
        const existing = resultMap.get(line.labTestId)!;
        await tx.labResult.update({
          where: { id: existing.id },
          data: {
            resultValue: line.resultValue,
            unit: line.unit ?? existing.unit,
            referenceRange: line.referenceRange ?? existing.referenceRange,
            isAbnormal: line.isAbnormal ?? false,
            remarks: line.remarks,
            performedById: user.id,
            performedAt: now,
          },
        });
      }
      return tx.labOrder.update({
        where: { id },
        data: {
          status: LabOrderStatus.RESULT_READY,
          processingAt: order.processingAt ?? now,
          resultReadyAt: now,
          technicianId: order.technicianId ?? (user.role === Role.LAB_TECHNICIAN ? user.id : null),
          notes: dto.notes ?? order.notes,
        },
        include: { results: { include: { labTest: true } } },
      });
    });

    await this.audit.log({
      userId: user.id,
      hospitalId: order.hospitalId,
      action: 'UPDATE',
      entity: 'LabOrder',
      entityId: id,
      description: `Results recorded for ${order.orderCode} (${dto.results.length} test(s))`,
    });
    return updated;
  }

  async approve(user: AuthUser, id: string) {
    if (user.role === Role.LAB_TECHNICIAN) {
      throw new ForbiddenException('Results must be approved by a doctor or hospital administrator');
    }
    return this.changeStatus(user, id, { status: LabOrderStatus.APPROVED });
  }

  async stats(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [statusGroups, todayOrders, urgentPending, completedToday, approvedOrders] =
      await this.prisma.$transaction([
        this.prisma.labOrder.groupBy({ by: ['status'], where: scope, _count: { _all: true }, orderBy: { status: 'asc' } }),
        this.prisma.labOrder.count({ where: { ...scope, orderedAt: { gte: start } } }),
        this.prisma.labOrder.count({
          where: {
            ...scope,
            priority: { in: ['URGENT', 'STAT'] },
            status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'RESULT_READY'] },
          },
        }),
        this.prisma.labOrder.count({ where: { ...scope, approvedAt: { gte: start } } }),
        this.prisma.labOrder.findMany({
          where: { ...scope, status: 'APPROVED' },
          include: { results: { include: { labTest: { select: { price: true } } } } },
          take: 500,
        }),
      ]);
    const counts: Record<string, number> = {};
    for (const group of statusGroups) counts[group.status] = (group._count as { _all: number })._all;
    const totalRevenue = approvedOrders.reduce(
      (sum, order) => sum + order.results.reduce((s, r) => s + toNumber(r.labTest.price), 0),
      0,
    );
    return {
      total: Object.values(counts).reduce((a, b) => a + b, 0),
      ordered: counts.ORDERED ?? 0,
      sampleCollected: counts.SAMPLE_COLLECTED ?? 0,
      processing: counts.PROCESSING ?? 0,
      resultReady: counts.RESULT_READY ?? 0,
      approved: counts.APPROVED ?? 0,
      cancelled: counts.CANCELLED ?? 0,
      todayOrders,
      urgentPending,
      completedToday,
      revenue: Math.round(totalRevenue * 100) / 100,
    };
  }

  async reportPdf(user: AuthUser, id: string): Promise<{ bytes: Uint8Array; code: string }> {
    const order = await this.getOrder(user, id);
    if (!([LabOrderStatus.RESULT_READY, LabOrderStatus.APPROVED] as LabOrderStatus[]).includes(order.status)) {
      throw new BadRequestException('The report is available once results have been recorded');
    }
    const bytes = await this.pdf.renderCached(`lab:${id}`, {
      title: 'Laboratory Report',
      subtitle: order.orderCode,
      hospital: {
        name: order.hospital.name,
        line1: order.hospital.line1,
        city: order.hospital.city,
        state: order.hospital.state,
        phone: order.hospital.phone,
        email: order.hospital.email,
        code: order.hospital.code,
      },
      meta: [
        ['Order No', order.orderCode],
        ['Ordered', formatDateLong(order.orderedAt)],
        ['Patient', `${order.patient.firstName} ${order.patient.lastName}`],
        ['Patient ID', order.patient.patientCode],
        ['Gender', order.patient.gender],
        ['Phone', order.patient.phone],
        ['Referring doctor', `Dr. ${order.doctor.user.firstName} ${order.doctor.user.lastName}`],
        ['Priority', order.priority],
        ['Status', order.status.replace(/_/g, ' ')],
        ['Reported', formatDateLong(order.resultReadyAt)],
      ],
      sections: [
        {
          heading: 'Results',
          table: {
            headers: ['Test', 'Result', 'Unit', 'Reference range', 'Flag'],
            rows: order.results.map((r) => [
              r.labTest.name,
              r.resultValue ?? '-',
              r.unit ?? r.labTest.unit ?? '-',
              r.referenceRange ?? r.labTest.referenceRange ?? '-',
              r.isAbnormal ? 'ABNORMAL' : 'Normal',
            ]),
            widths: [32, 18, 12, 24, 14],
          },
        },
        ...(order.results.some((r) => r.remarks)
          ? [
              {
                heading: 'Remarks',
                lines: order.results
                  .filter((r) => r.remarks)
                  .map((r) => `${r.labTest.name}: ${r.remarks}`),
              },
            ]
          : []),
        ...(order.notes ? [{ heading: 'Clinical notes', lines: [order.notes] }] : []),
        {
          heading: 'Billing summary',
          table: {
            headers: ['Test', 'Price'],
            rows: order.results.map((r) => [r.labTest.name, formatMoney(toNumber(r.labTest.price))]),
            widths: [70, 30],
          },
        },
      ],
      footerNote:
        order.status === LabOrderStatus.APPROVED
          ? `Approved report ${order.orderCode} | ${order.hospital.name}`
          : `PRELIMINARY — awaiting approval | ${order.orderCode}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: order.hospitalId,
      action: 'EXPORT',
      entity: 'LabOrder',
      entityId: id,
      description: `Lab report ${order.orderCode} downloaded`,
    });
    return { bytes, code: order.orderCode };
  }

  /** Line items for billing a lab order. */
  async billableItems(hospitalId: string, orderId: string) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id: orderId, hospitalId },
      include: { results: { include: { labTest: true } } },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    return {
      patientId: order.patientId,
      items: order.results.map((result) => ({
        category: 'LABORATORY' as const,
        description: `${result.labTest.name} (${result.labTest.code})`,
        quantity: 1,
        unitPrice: toNumber(result.labTest.price),
        referenceId: order.id,
      })),
    };
  }
}
