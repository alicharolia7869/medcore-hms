import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LaboratoryService } from '../laboratory/laboratory.service';
import { PharmacyService } from '../pharmacy/pharmacy.service';
import { AuthUser } from '../common/types';
import { dateRange, round2, startOfDay, tenantScope, toNumber } from '../common/utils';

const ADMIN_ROLES: Role[] = [Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.ACCOUNTANT];

function monthSeries(months: number) {
  const out: Array<{ key: string; label: string; start: Date; end: Date }> = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i -= 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    out.push({
      key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
      label: start.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      start,
      end,
    });
  }
  return out;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly laboratory: LaboratoryService,
    private readonly pharmacy: PharmacyService,
  ) {}

  private assertCanSeeFinancials(user: AuthUser) {
    if (!ADMIN_ROLES.includes(user.role)) {
      throw new ForbiddenException('Financial analytics are restricted');
    }
  }

  async overview(user: AuthUser, hospitalId?: string) {
    if (user.role === Role.PATIENT) return this.patientOverview(user);

    const scope = tenantScope(user, hospitalId);
    const today = startOfDay(new Date());
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const now = new Date();
    const canSeeMoney = ADMIN_ROLES.includes(user.role);

    const appointmentScope: Prisma.AppointmentWhereInput = {
      ...scope,
      ...(user.role === Role.DOCTOR
        ? { doctorId: user.doctorId ?? '__none__' }
        : {}),
    };

    const [
      totalPatients,
      newPatients,
      activeDoctors,
      staffCount,
      appointmentsToday,
      completedToday,
      pendingAppointments,
      upcoming,
    ] = await this.prisma.$transaction([
      this.prisma.patient.count({ where: { ...scope, deletedAt: null } }),
      this.prisma.patient.count({ where: { ...scope, deletedAt: null, createdAt: { gte: monthStart } } }),
      this.prisma.doctor.count({ where: { ...scope, isActive: true, deletedAt: null } }),
      this.prisma.user.count({ where: { ...scope, role: { not: Role.PATIENT }, isActive: true, deletedAt: null } }),
      this.prisma.appointment.count({
        where: { ...appointmentScope, scheduledAt: { gte: today, lt: new Date(today.getTime() + 86_400_000) } },
      }),
      this.prisma.appointment.count({
        where: { ...appointmentScope, status: 'COMPLETED', scheduledAt: { gte: today } },
      }),
      this.prisma.appointment.count({
        where: { ...appointmentScope, status: { in: ['PENDING', 'CONFIRMED'] }, scheduledAt: { gte: today } },
      }),
      this.prisma.appointment.findMany({
        where: {
          ...appointmentScope,
          scheduledAt: { gte: now },
          status: { in: ['PENDING', 'CONFIRMED', 'CONFIRMED'] },
        },
        include: {
          patient: { select: { id: true, firstName: true, lastName: true, patientCode: true } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          department: { select: { name: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
      }),
    ]);

    let revenueToday = 0;
    let revenueMonth = 0;
    let outstanding = 0;
    let pendingInvoices = 0;
    let totalBilled = 0;
    let collected = 0;

    if (canSeeMoney) {
      const [todayPayments, monthPayments, invoiceStats, pendingCount] = await this.prisma.$transaction([
        this.prisma.payment.aggregate({
          where: { ...scope, status: 'SUCCESS', paidAt: { gte: today } },
          _sum: { amount: true, refundedAmount: true },
        }),
        this.prisma.payment.aggregate({
          where: { ...scope, status: 'SUCCESS', paidAt: { gte: monthStart } },
          _sum: { amount: true, refundedAmount: true },
        }),
        this.prisma.invoice.aggregate({
          where: scope,
          _sum: { totalAmount: true, paidAmount: true, balanceDue: true },
        }),
        this.prisma.invoice.count({ where: { ...scope, status: { in: ['PENDING', 'PARTIALLY_PAID'] } } }),
      ]);
      revenueToday = round2(toNumber(todayPayments._sum.amount) - toNumber(todayPayments._sum.refundedAmount));
      revenueMonth = round2(toNumber(monthPayments._sum.amount) - toNumber(monthPayments._sum.refundedAmount));
      outstanding = round2(toNumber(invoiceStats._sum.balanceDue));
      totalBilled = round2(toNumber(invoiceStats._sum.totalAmount));
      collected = round2(toNumber(invoiceStats._sum.paidAmount));
      pendingInvoices = pendingCount;
    }

    const [lowStock, lab, prescriptionsPending, rooms] = await Promise.all([
      this.canInventory(user) ? this.pharmacy.stats(user, hospitalId) : Promise.resolve(null),
      this.canLab(user) ? this.laboratory.stats(user, hospitalId) : Promise.resolve(null),
      this.prisma.prescription.count({ where: { ...scope, status: { in: ['ISSUED', 'PARTIALLY_DISPENSED'] } } }),
      this.prisma.room.findMany({ where: scope, select: { status: true } }),
    ]);

    const trends = await this.trendData(scope, 6);

    const appointmentStatus = await this.prisma.appointment.groupBy({
      by: ['status'],
      where: appointmentScope,
      _count: { _all: true },
      orderBy: { status: 'asc' },
    });
    const patientsByGender = await this.prisma.patient.groupBy({
      by: ['gender'],
      where: { ...scope, deletedAt: null },
      _count: { _all: true },
      orderBy: { gender: 'asc' },
    });

    const stats: Record<string, number | null> = {
      totalPatients,
      newPatients,
      activeDoctors,
      staffCount,
      appointmentsToday,
      completedToday,
      pendingAppointments,
      prescriptionsPending,
      lowStockCount: lowStock?.lowStockCount ?? null,
      expiringCount: lowStock?.expiringCount ?? null,
      labPending: lab ? lab.ordered + lab.sampleCollected + lab.processing + lab.resultReady : null,
      bedsTotal: rooms.length,
      bedsOccupied: rooms.filter((r) => r.status === 'OCCUPIED').length,
    };
    if (canSeeMoney) {
      stats.revenueToday = revenueToday;
      stats.revenueMonth = revenueMonth;
      stats.outstanding = outstanding;
      stats.pendingInvoices = pendingInvoices;
      stats.totalBilled = totalBilled;
      stats.collected = collected;
    }

    return {
      role: user.role,
      stats,
      today: {
        appointmentsToday,
        completedToday,
        upcoming: upcoming.slice(0, 5),
      },
      trends: { revenue: trends.revenue, appointments: trends.appointments },
      distribution: {
        appointmentStatus: appointmentStatus.map((row) => ({ status: row.status, count: row._count._all })),
        patientsByGender: patientsByGender.map((row) => ({ gender: row.gender, count: row._count._all })),
      },
      alerts: {
        lowStock: lowStock?.lowStockCount ?? 0,
        expiring: lowStock?.expiringCount ?? 0,
        labPending: lab ? lab.ordered + lab.processing : 0,
        outstandingInvoices: canSeeMoney ? pendingInvoices : 0,
      },
    };
  }

  private canInventory(user: AuthUser) {
    return ([Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.PHARMACIST, Role.ACCOUNTANT] as Role[]).includes(user.role);
  }

  private canLab(user: AuthUser) {
    return ([Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN, Role.LAB_TECHNICIAN, Role.DOCTOR] as Role[]).includes(user.role);
  }

  private async patientOverview(user: AuthUser) {
    if (!user.patientId) throw new ForbiddenException('No patient profile linked');
    const today = startOfDay(new Date());
    const [upcoming, invoices, labOrders, prescriptions, records] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where: { patientId: user.patientId, scheduledAt: { gte: new Date() }, status: { in: ['PENDING', 'CONFIRMED', 'CONFIRMED'] } },
        include: {
          doctor: { include: { user: { select: { firstName: true, lastName: true } }, department: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 5,
      }),
      this.prisma.invoice.findMany({
        where: { patientId: user.patientId },
        select: { totalAmount: true, paidAmount: true, balanceDue: true, status: true },
      }),
      this.prisma.labOrder.findMany({
        where: { patientId: user.patientId },
        select: { id: true, orderCode: true, status: true, orderedAt: true, results: { select: { id: true } } },
        orderBy: { orderedAt: 'desc' },
        take: 5,
      }),
      this.prisma.prescription.count({
        where: { patientId: user.patientId, status: { in: ['ISSUED', 'PARTIALLY_DISPENSED'] } },
      }),
      this.prisma.medicalRecord.findMany({
        where: { patientId: user.patientId, isVoided: false },
        select: { id: true, recordCode: true, diagnosis: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 3,
      }),
    ]);
    const outstanding = round2(invoices.reduce((sum, i) => sum + toNumber(i.balanceDue), 0));
    const unpaid = invoices.filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status)).length;
    return {
      role: user.role,
      stats: {
        appointmentsToday: upcoming.filter((a) => a.scheduledAt < new Date(today.getTime() + 86_400_000)).length,
        upcomingAppointments: upcoming.length,
        outstandingBalance: outstanding,
        unpaidInvoices: unpaid,
        activePrescriptions: prescriptions,
        pendingLabReports: labOrders.filter((o) => o.status !== 'APPROVED').length,
      },
      upcoming,
      labOrders,
      recentRecords: records,
      outstandingInvoices: unpaid,
    };
  }

  private async trendData(scope: Prisma.PaymentWhereInput | Record<string, unknown>, months: number) {
    const series = monthSeries(months);
    const start = series[0].start;
    const paymentWhere = { ...(scope as object), status: 'SUCCESS' as const, paidAt: { gte: start } };
    const appointmentWhere = { ...(scope as object), scheduledAt: { gte: start } };
    const [payments, appointments] = await Promise.all([
      this.prisma.payment.findMany({
        where: paymentWhere as Prisma.PaymentWhereInput,
        select: { amount: true, refundedAmount: true, paidAt: true },
      }),
      this.prisma.appointment.findMany({
        where: appointmentWhere as Prisma.AppointmentWhereInput,
        select: { scheduledAt: true, status: true },
      }),
    ]);
    return {
      revenue: series.map((bucket) => ({
        month: bucket.key,
        label: bucket.label,
        value: round2(
          payments
            .filter((p) => p.paidAt && p.paidAt >= bucket.start && p.paidAt < bucket.end)
            .reduce((sum, p) => sum + toNumber(p.amount) - toNumber(p.refundedAmount), 0),
        ),
      })),
      appointments: series.map((bucket) => ({
        month: bucket.key,
        label: bucket.label,
        value: appointments.filter((a) => a.scheduledAt >= bucket.start && a.scheduledAt < bucket.end).length,
      })),
    };
  }

  async revenue(user: AuthUser, query: Record<string, string | undefined>) {
    this.assertCanSeeFinancials(user);
    const scope = tenantScope(user, query.hospitalId);
    const months = Math.min(24, Math.max(1, Number(query.months) || 6));
    const series = monthSeries(months);
    const start = series[0].start;
    const [payments, invoices] = await Promise.all([
      this.prisma.payment.findMany({
        where: { ...scope, status: { in: ['SUCCESS', 'REFUNDED'] }, paidAt: { gte: start } },
        select: { amount: true, refundedAmount: true, method: true, paidAt: true },
      }),
      this.prisma.invoice.findMany({
        where: { ...scope, issuedAt: { gte: start } },
        select: { totalAmount: true, paidAmount: true, balanceDue: true, issuedAt: true, status: true },
      }),
    ]);
    const data = series.map((bucket) => {
      const bucketPayments = payments.filter((p) => p.paidAt && p.paidAt >= bucket.start && p.paidAt < bucket.end);
      const bucketInvoices = invoices.filter((i) => i.issuedAt >= bucket.start && i.issuedAt < bucket.end);
      return {
        month: bucket.key,
        label: bucket.label,
        revenue: round2(bucketPayments.reduce((sum, p) => sum + toNumber(p.amount) - toNumber(p.refundedAmount), 0)),
        invoiced: round2(bucketInvoices.reduce((sum, i) => sum + toNumber(i.totalAmount), 0)),
        collected: round2(bucketInvoices.reduce((sum, i) => sum + toNumber(i.paidAmount), 0)),
        outstanding: round2(bucketInvoices.reduce((sum, i) => sum + toNumber(i.balanceDue), 0)),
        transactions: bucketPayments.length,
      };
    });
    return {
      data,
      totalRevenue: round2(data.reduce((sum, row) => sum + row.revenue, 0)),
      totalInvoiced: round2(data.reduce((sum, row) => sum + row.invoiced, 0)),
    };
  }

  async appointments(user: AuthUser, query: Record<string, string | undefined>) {
    const scope = tenantScope(user, query.hospitalId);
    const days = Math.min(90, Math.max(7, Number(query.days) || 30));
    const start = startOfDay(new Date(Date.now() - (days - 1) * 86_400_000));
    const where: Prisma.AppointmentWhereInput = {
      ...scope,
      scheduledAt: { gte: start },
      ...(user.role === Role.DOCTOR ? { doctorId: user.doctorId ?? '__none__' } : {}),
    };
    const rows = await this.prisma.appointment.findMany({
      where,
      select: { scheduledAt: true, status: true, type: true },
    });
    const data: Array<{ date: string; label: string; total: number; completed: number; cancelled: number; pending: number }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const day = startOfDay(new Date(Date.now() - i * 86_400_000));
      const next = new Date(day.getTime() + 86_400_000);
      const dayRows = rows.filter((r) => r.scheduledAt >= day && r.scheduledAt < next);
      data.push({
        date: day.toISOString().slice(0, 10),
        label: day.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        total: dayRows.length,
        completed: dayRows.filter((r) => r.status === 'COMPLETED').length,
        cancelled: dayRows.filter((r) => r.status === 'CANCELLED').length,
        pending: dayRows.filter((r) => ['PENDING', 'CONFIRMED'].includes(r.status)).length,
      });
    }
    const byType = await this.prisma.appointment.groupBy({
      by: ['type'],
      where,
      _count: { _all: true },
      orderBy: { type: 'asc' },
    });
    return {
      data,
      byType: byType.map((row) => ({ type: row.type, count: row._count._all })),
      total: rows.length,
    };
  }

  async patients(user: AuthUser, query: Record<string, string | undefined>) {
    const scope = tenantScope(user, query.hospitalId);
    const months = Math.min(24, Math.max(1, Number(query.months) || 6));
    const series = monthSeries(months);
    const start = series[0].start;
    const [patients, genders, statuses] = await Promise.all([
      this.prisma.patient.findMany({
        where: { ...scope, deletedAt: null, createdAt: { gte: start } },
        select: { createdAt: true },
      }),
      this.prisma.patient.groupBy({ by: ['gender'], where: { ...scope, deletedAt: null }, _count: { _all: true }, orderBy: { gender: 'asc' } }),
      this.prisma.patient.groupBy({ by: ['status'], where: { ...scope, deletedAt: null }, _count: { _all: true }, orderBy: { status: 'asc' } }),
    ]);
    return {
      data: series.map((bucket) => ({
        month: bucket.key,
        label: bucket.label,
        value: patients.filter((p) => p.createdAt >= bucket.start && p.createdAt < bucket.end).length,
      })),
      byGender: genders.map((g) => ({ gender: g.gender, count: g._count._all })),
      byStatus: statuses.map((s) => ({ status: s.status, count: s._count._all })),
      total: await this.prisma.patient.count({ where: { ...scope, deletedAt: null } }),
    };
  }

  async departments(user: AuthUser, query: Record<string, string | undefined>) {
    this.assertCanSeeFinancials(user);
    const scope = tenantScope(user, query.hospitalId);
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : new Date();
    const range = dateRange(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));

    const departments = await this.prisma.department.findMany({
      where: { ...scope, deletedAt: null },
      include: {
        _count: { select: { doctors: true } },
        appointments: {
          where: { scheduledAt: range },
          select: { id: true, status: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    const invoices = await this.prisma.invoice.findMany({
      where: { ...scope, issuedAt: range },
      select: { totalAmount: true, paidAmount: true, appointment: { select: { departmentId: true } } },
    });
    return departments
      .map((dept) => {
        const revenue = invoices
          .filter((i) => i.appointment?.departmentId === dept.id)
          .reduce((sum, i) => sum + toNumber(i.totalAmount), 0);
        return {
          id: dept.id,
          name: dept.name,
          code: dept.code,
          doctors: dept._count.doctors,
          appointments: dept.appointments.length,
          completed: dept.appointments.filter((a) => a.status === 'COMPLETED').length,
          revenue: round2(revenue),
        };
      })
      .sort((a, b) => b.appointments - a.appointments);
  }

  async doctors(user: AuthUser, query: Record<string, string | undefined>) {
    this.assertCanSeeFinancials(user);
    const scope = tenantScope(user, query.hospitalId);
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : new Date();
    const range = dateRange(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));

    const doctors = await this.prisma.doctor.findMany({
      where: { ...scope, deletedAt: null },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        department: { select: { name: true } },
        appointments: { where: { scheduledAt: range }, select: { id: true, status: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const invoices = await this.prisma.invoice.findMany({
      where: { ...scope, issuedAt: range },
      select: { totalAmount: true, appointment: { select: { doctorId: true } } },
    });
    return doctors
      .map((doctor) => ({
        id: doctor.id,
        name: `Dr. ${doctor.user.firstName} ${doctor.user.lastName}`,
        specialization: doctor.specialization,
        department: doctor.department?.name ?? '-',
        appointments: doctor.appointments.length,
        completed: doctor.appointments.filter((a) => a.status === 'COMPLETED').length,
        revenue: round2(
          invoices
            .filter((i) => i.appointment?.doctorId === doctor.id)
            .reduce((sum, i) => sum + toNumber(i.totalAmount), 0),
        ),
      }))
      .sort((a, b) => b.appointments - a.appointments);
  }

  async pharmacyReport(user: AuthUser, query: Record<string, string | undefined>) {
    const scope = tenantScope(user, query.hospitalId);
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : new Date();
    const range = dateRange(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));

    const grouped = await this.prisma.inventoryTransaction.groupBy({
      by: ['medicineId'],
      where: { ...scope, type: 'DISPENSE', createdAt: range },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'asc' } },
      take: 10,
    });
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: grouped.map((g) => g.medicineId) } },
      select: { id: true, name: true, unit: true, mrp: true },
    });
    const map = new Map(medicines.map((m) => [m.id, m]));
    const stats = await this.pharmacy.stats(user, query.hospitalId);
    return {
      topDispensed: grouped
        .map((g) => {
          const medicine = map.get(g.medicineId);
          const units = Math.abs(g._sum.quantity ?? 0);
          return {
            id: g.medicineId,
            name: medicine?.name ?? 'Unknown',
            unit: medicine?.unit ?? 'unit',
            units,
            value: round2(units * toNumber(medicine?.mrp)),
          };
        })
        .sort((a, b) => b.units - a.units),
      stats,
    };
  }

  async payments(user: AuthUser, query: Record<string, string | undefined>) {
    this.assertCanSeeFinancials(user);
    const scope = tenantScope(user, query.hospitalId);
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : new Date();
    const range = dateRange(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));

    const grouped = await this.prisma.payment.groupBy({
      by: ['method'],
      where: { ...scope, status: { in: ['SUCCESS', 'REFUNDED'] }, createdAt: range },
      _sum: { amount: true, refundedAmount: true },
      _count: { _all: true },
      orderBy: { method: 'asc' },
    });
    return {
      byMethod: grouped.map((row) => ({
        method: row.method,
        amount: round2(toNumber(row._sum.amount) - toNumber(row._sum.refundedAmount)),
        count: row._count._all,
      })),
      total: round2(
        grouped.reduce((sum, row) => sum + toNumber(row._sum.amount) - toNumber(row._sum.refundedAmount), 0),
      ),
    };
  }

  async exportCsv(user: AuthUser, query: Record<string, string | undefined>) {
    const report = query.report || 'revenue';
    let header: string[] = [];
    let rows: (string | number)[][] = [];

    if (report === 'revenue') {
      const data = await this.revenue(user, query);
      header = ['Month', 'Revenue', 'Invoiced', 'Collected', 'Outstanding', 'Transactions'];
      rows = data.data.map((row) => [
        row.label,
        row.revenue.toFixed(2),
        row.invoiced.toFixed(2),
        row.collected.toFixed(2),
        row.outstanding.toFixed(2),
        row.transactions,
      ]);
    } else if (report === 'appointments') {
      const data = await this.appointments(user, query);
      header = ['Date', 'Total', 'Completed', 'Cancelled', 'Pending'];
      rows = data.data.map((row) => [row.date, row.total, row.completed, row.cancelled, row.pending]);
    } else if (report === 'patients') {
      const data = await this.patients(user, query);
      header = ['Month', 'New patients'];
      rows = data.data.map((row) => [row.label, row.value]);
    } else if (report === 'doctors') {
      const data = await this.doctors(user, query);
      header = ['Doctor', 'Specialization', 'Department', 'Appointments', 'Completed', 'Revenue'];
      rows = data.map((row) => [
        row.name,
        row.specialization,
        row.department,
        row.appointments,
        row.completed,
        row.revenue.toFixed(2),
      ]);
    } else if (report === 'departments') {
      const data = await this.departments(user, query);
      header = ['Department', 'Code', 'Doctors', 'Appointments', 'Completed', 'Revenue'];
      rows = data.map((row) => [row.name, row.code, row.doctors, row.appointments, row.completed, row.revenue.toFixed(2)]);
    } else if (report === 'pharmacy') {
      const data = await this.pharmacyReport(user, query);
      header = ['Medicine', 'Unit', 'Units dispensed', 'Retail value'];
      rows = data.topDispensed.map((row) => [row.name, row.unit, row.units, row.value.toFixed(2)]);
    } else if (report === 'payments') {
      const data = await this.payments(user, query);
      header = ['Method', 'Transactions', 'Amount'];
      rows = data.byMethod.map((row) => [row.method, row.count, row.amount.toFixed(2)]);
    } else {
      throw new ForbiddenException('Unknown report');
    }

    const escape = (value: unknown) => {
      const text = String(value ?? '').replace(/"/g, '""');
      return /[",\n]/.test(text) ? `"${text}"` : text;
    };
    return [header, ...rows].map((row) => row.map(escape).join(',')).join('\n');
  }
}
