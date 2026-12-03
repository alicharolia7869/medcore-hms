import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { DoctorsService } from '../doctors/doctors.service';
import { AuthUser } from '../common/types';
import {
  dateRange,
  endOfDay,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  startOfDay,
  tenantScope,
} from '../common/utils';
import {
  addMinutes,
  overlaps,
  parseDateOnly,
  parseTimeToMinutes,
} from '../common/scheduling';

const ACTIVE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.IN_PROGRESS,
];
const UUIDISH = /^[a-z0-9]{20,}$/i;

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly doctors: DoctorsService,
  ) {}

  private scopedWhere(user: AuthUser, query: Record<string, string | undefined>): Prisma.AppointmentWhereInput {
    const where: Prisma.AppointmentWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked to this account');
      where.patientId = user.patientId;
    } else if (user.role === Role.DOCTOR) {
      if (!user.doctorId) throw new ForbiddenException('No doctor profile linked to this account');
      where.doctorId = user.doctorId;
    } else if (query.doctorId) {
      where.doctorId = query.doctorId;
    }
    if (user.role !== Role.PATIENT && query.patientId) where.patientId = query.patientId;
    if (query.departmentId) where.departmentId = query.departmentId;
    if (query.status) {
      const statuses = query.status.split(',').filter(Boolean) as AppointmentStatus[];
      where.status = statuses.length > 1 ? { in: statuses } : statuses[0];
    }
    if (query.from || query.to) where.scheduledAt = dateRange(query.from, query.to);
    if (query.search) {
      where.OR = [
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: query.search, mode: 'insensitive' } } },
        { patient: { phone: { contains: query.search, mode: 'insensitive' } } },
        { doctor: { user: { firstName: { contains: query.search, mode: 'insensitive' } } } },
        { doctor: { user: { lastName: { contains: query.search, mode: 'insensitive' } } } },
        { reason: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.focus && UUIDISH.test(query.focus)) {
      where.OR = [...(where.OR ?? []), { id: query.focus }];
    }
    return where;
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query);
    const sortOrder: Prisma.SortOrder = query.sortOrder === 'desc' ? 'desc' : 'asc';
    const orderBy: Prisma.AppointmentOrderByWithRelationInput =
      query.sortBy === 'createdAt' ? { createdAt: sortOrder } : { scheduledAt: sortOrder };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        include: {
          patient: {
            select: {
              id: true,
              patientCode: true,
              firstName: true,
              lastName: true,
              phone: true,
              gender: true,
              dateOfBirth: true,
              email: true,
            },
          },
          doctor: {
            include: {
              user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
              department: { select: { id: true, name: true } },
            },
          },
          department: { select: { id: true, name: true } },
          _count: { select: { medicalRecords: true, prescriptions: true, labOrders: true } },
        },
        orderBy,
        skip,
        take,
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const where = this.scopedWhere(user, {});
    const appointment = await this.prisma.appointment.findFirst({
      where: { ...where, id },
      include: {
        patient: { include: { address: true } },
        doctor: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } }, department: true } },
        department: true,
        medicalRecords: { where: { isVoided: false }, orderBy: { createdAt: 'desc' } },
        prescriptions: { include: { items: true }, orderBy: { issuedAt: 'desc' } },
        labOrders: { include: { results: { include: { labTest: true } } } },
        invoices: { include: { payments: true } },
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  async calendar(user: AuthUser, query: Record<string, string | undefined>) {
    const from = query.from ? parseDateOnly(query.from) : startOfDay(new Date());
    const to = query.to ? new Date(parseDateOnly(query.to).getTime() + 86_400_000) : new Date(from.getTime() + 7 * 86_400_000);
    const where = this.scopedWhere(user, { ...query, from: undefined, to: undefined });
    where.scheduledAt = { gte: from, lt: to, ...(query.doctorId ? {} : {}) };

    const rows = await this.prisma.appointment.findMany({
      where,
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, patientCode: true, phone: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 1000,
    });

    return rows.map((row) => ({
      id: row.id,
      title: `${row.patient.firstName} ${row.patient.lastName}`,
      start: row.scheduledAt.toISOString(),
      end: addMinutes(row.scheduledAt, row.durationMinutes).toISOString(),
      status: row.status,
      type: row.type,
      patientId: row.patientId,
      patientCode: row.patient.patientCode,
      patientPhone: row.patient.phone,
      doctorId: row.doctorId,
      doctorName: `Dr. ${row.doctor.user.firstName} ${row.doctor.user.lastName}`,
      reason: row.reason,
    }));
  }

  private async assertNoConflict(
    tx: Prisma.TransactionClient,
    input: {
      hospitalId: string;
      doctorId: string;
      patientId: string;
      scheduledAt: Date;
      durationMinutes: number;
      excludeId?: string;
    },
  ) {
    const dayStart = startOfDay(input.scheduledAt);
    const dayEnd = endOfDay(input.scheduledAt);
    const end = addMinutes(input.scheduledAt, input.durationMinutes);

    const sameDoctor = await tx.appointment.findMany({
      where: {
        doctorId: input.doctorId,
        status: { in: ACTIVE_STATUSES },
        scheduledAt: { gte: dayStart, lte: dayEnd },
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      },
      select: { id: true, scheduledAt: true, durationMinutes: true, patient: { select: { firstName: true, lastName: true } } },
    });
    const doctorClash = sameDoctor.find((a) =>
      overlaps(input.scheduledAt, end, a.scheduledAt, addMinutes(a.scheduledAt, a.durationMinutes)),
    );
    if (doctorClash) {
      throw new ConflictException(
        `The doctor already has an appointment at that time (${doctorClash.patient.firstName} ${doctorClash.patient.lastName})`,
      );
    }

    const samePatient = await tx.appointment.findMany({
      where: {
        patientId: input.patientId,
        status: { in: ACTIVE_STATUSES },
        scheduledAt: { gte: dayStart, lte: dayEnd },
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      },
      select: { id: true, scheduledAt: true, durationMinutes: true },
    });
    const patientClash = samePatient.find((a) =>
      overlaps(input.scheduledAt, end, a.scheduledAt, addMinutes(a.scheduledAt, a.durationMinutes)),
    );
    if (patientClash) {
      throw new ConflictException('This patient already has another appointment in that time slot');
    }
  }

  private async assertWithinSchedule(doctorId: string, scheduledAt: Date, durationMinutes: number) {
    const schedules = await this.prisma.doctorSchedule.findMany({
      where: { doctorId, dayOfWeek: scheduledAt.getDay(), isActive: true },
    });
    if (schedules.length === 0) return false;
    const startMinutes = scheduledAt.getHours() * 60 + scheduledAt.getMinutes();
    const endMinutes = startMinutes + durationMinutes;
    return schedules.some(
      (s) =>
        startMinutes >= parseTimeToMinutes(s.startTime) && endMinutes <= parseTimeToMinutes(s.endTime),
    );
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) throw new BadRequestException('Invalid appointment date/time');
    if (scheduledAt.getTime() < Date.now() - 5 * 60_000) {
      throw new BadRequestException('Appointment time cannot be in the past');
    }

    const [doctor, patient] = await Promise.all([
      this.prisma.doctor.findFirst({
        where: { id: dto.doctorId, hospitalId, deletedAt: null, isActive: true },
        include: { user: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.patient.findFirst({
        where: { id: dto.patientId, hospitalId, deletedAt: null },
      }),
    ]);
    if (!doctor) throw new BadRequestException('Doctor not found in this hospital');
    if (!patient) throw new BadRequestException('Patient not found in this hospital');
    if (user.role === Role.PATIENT && user.patientId !== patient.id) {
      throw new ForbiddenException('Patients can only book for themselves');
    }

    const duration = dto.durationMinutes ?? 30;
    const isEmergency = dto.type === 'EMERGENCY';
    if (!isEmergency) {
      const withinSchedule = await this.assertWithinSchedule(doctor.id, scheduledAt, duration);
      if (!withinSchedule && await this.prisma.doctorSchedule.count({ where: { doctorId: doctor.id, isActive: true } })) {
        throw new BadRequestException('The requested time is outside this doctor consulting hours');
      }
    }

    const created = await this.prisma.$transaction(
      async (tx) => {
        await this.assertNoConflict(tx, {
          hospitalId,
          doctorId: doctor.id,
          patientId: patient.id,
          scheduledAt,
          durationMinutes: duration,
        });
        return tx.appointment.create({
          data: {
            hospitalId,
            patientId: patient.id,
            doctorId: doctor.id,
            departmentId: dto.departmentId || doctor.departmentId,
            scheduledAt,
            durationMinutes: duration,
            type: dto.type ?? 'SCHEDULED',
            status: isEmergency ? AppointmentStatus.CONFIRMED : AppointmentStatus.PENDING,
            reason: dto.reason,
            notes: dto.notes,
            fee: dto.fee ?? doctor.consultationFee,
            createdById: user.id,
          },
          include: {
            patient: { select: { id: true, userId: true, firstName: true, lastName: true, email: true, phone: true, patientCode: true } },
            doctor: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
            department: true,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    const when = created.scheduledAt.toLocaleString('en-IN');
    if (created.patient.userId) {
      await this.notifications.create({
        userId: created.patient.userId,
        hospitalId,
        type: isEmergency ? 'EMERGENCY_APPOINTMENT' : 'APPOINTMENT_CONFIRMED',
        severity: isEmergency ? 'CRITICAL' : 'SUCCESS',
        title: isEmergency ? 'Emergency appointment booked' : 'Appointment booked',
        message: `Your appointment with Dr. ${created.doctor.user.firstName} ${created.doctor.user.lastName} is scheduled for ${when}.`,
        link: `/appointments?focus=${created.id}`,
      });
    }
    await this.notifications.create({
      userId: created.doctor.user.id,
      hospitalId,
      type: isEmergency ? 'EMERGENCY_APPOINTMENT' : 'APPOINTMENT_CONFIRMED',
      severity: isEmergency ? 'CRITICAL' : 'INFO',
      title: isEmergency ? 'Emergency appointment' : 'New appointment',
      message: `${created.patient.firstName} ${created.patient.lastName} booked for ${when}.`,
      link: `/appointments?focus=${created.id}`,
    });
    if (isEmergency) {
      await this.notifications.notifyRoles(hospitalId, [Role.HOSPITAL_ADMIN, Role.NURSE], {
        type: 'EMERGENCY_APPOINTMENT',
        severity: 'CRITICAL',
        title: 'Emergency appointment booked',
        message: `${created.patient.firstName} ${created.patient.lastName} with Dr. ${created.doctor.user.lastName} at ${when}.`,
        link: `/appointments?focus=${created.id}`,
      });
    }
    if (created.patient.email) {
      void this.mail.sendAppointment(
        created.patient.email,
        created.patient.firstName,
        `Your appointment with Dr. ${created.doctor.user.firstName} ${created.doctor.user.lastName} is booked for <strong>${when}</strong>.`,
      );
    }
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Appointment',
      entityId: created.id,
      description: `Appointment booked for ${created.patient.patientCode} with Dr. ${created.doctor.user.lastName}`,
    });
    return created;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const existing = await this.prisma.appointment.findFirst({
      where: { ...this.scopedWhere(user, {}), id },
    });
    if (!existing) throw new NotFoundException('Appointment not found');
    if (([AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED] as AppointmentStatus[]).includes(existing.status)) {
      throw new BadRequestException('Completed or cancelled appointments cannot be rescheduled');
    }
    if (user.role === Role.PATIENT && existing.patientId !== user.patientId) {
      throw new ForbiddenException('You can only modify your own appointments');
    }

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : existing.scheduledAt;
    const duration = dto.durationMinutes ?? existing.durationMinutes;
    const doctorId = dto.doctorId ?? existing.doctorId;
    const patientId = dto.patientId ?? existing.patientId;

    const updated = await this.prisma.$transaction(
      async (tx) => {
        await this.assertNoConflict(tx, {
          hospitalId: existing.hospitalId,
          doctorId,
          patientId,
          scheduledAt,
          durationMinutes: duration,
          excludeId: id,
        });
        return tx.appointment.update({
          where: { id },
          data: {
            scheduledAt,
            durationMinutes: duration,
            doctorId,
            patientId,
            departmentId: dto.departmentId,
            type: dto.type,
            reason: dto.reason,
            notes: dto.notes,
            fee: dto.fee,
          },
          include: {
            patient: { select: { id: true, firstName: true, lastName: true, patientCode: true } },
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: id,
      description: 'Appointment rescheduled/updated',
    });
    return updated;
  }

  async setStatus(user: AuthUser, id: string, status: AppointmentStatus, note?: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { ...this.scopedWhere(user, {}), id },
      include: {
        patient: { select: { id: true, userId: true, firstName: true, lastName: true, email: true } },
        doctor: { include: { user: { select: { id: true } } } },
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    if (user.role === Role.PATIENT) {
      if (appointment.patientId !== user.patientId) throw new ForbiddenException('Not your appointment');
      if (status !== AppointmentStatus.CANCELLED) {
        throw new ForbiddenException('Patients can only cancel their appointments');
      }
      if (appointment.scheduledAt.getTime() < Date.now()) {
        throw new BadRequestException('Past appointments cannot be cancelled');
      }
    }
    if (user.role === Role.DOCTOR && appointment.doctorId !== user.doctorId) {
      throw new ForbiddenException('You can only update your own appointments');
    }

    const allowed: Record<AppointmentStatus, AppointmentStatus[]> = {
      PENDING: [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW, AppointmentStatus.IN_PROGRESS],
      CONFIRMED: [AppointmentStatus.IN_PROGRESS, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW, AppointmentStatus.COMPLETED],
      IN_PROGRESS: [AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED],
      COMPLETED: [AppointmentStatus.COMPLETED],
      CANCELLED: [],
      NO_SHOW: [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED],
    };
    if (appointment.status !== status && !allowed[appointment.status].includes(status)) {
      throw new BadRequestException(
        `Cannot change an appointment from ${appointment.status} to ${status}`,
      );
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        status,
        ...(status === AppointmentStatus.IN_PROGRESS ? { startedAt: new Date(), checkedInAt: appointment.checkedInAt ?? new Date() } : {}),
        ...(status === AppointmentStatus.COMPLETED ? { completedAt: new Date() } : {}),
        ...(status === AppointmentStatus.CANCELLED ? { cancelledReason: note } : {}),
        ...(note && status !== AppointmentStatus.CANCELLED ? { notes: note } : {}),
      },
      include: { patient: true, doctor: { include: { user: true } }, department: true },
    });

    if (status === AppointmentStatus.CONFIRMED) {
      if (appointment.patient.userId) {
        await this.notifications.create({
          userId: appointment.patient.userId,
          hospitalId: appointment.hospitalId,
          type: 'APPOINTMENT_CONFIRMED',
          severity: 'SUCCESS',
          title: 'Appointment confirmed',
          message: `Your appointment on ${appointment.scheduledAt.toLocaleString('en-IN')} is confirmed.`,
          link: `/appointments?focus=${id}`,
        });
      }
    }
    if (status === AppointmentStatus.CANCELLED) {
      if (appointment.patient.userId) {
        await this.notifications.create({
          userId: appointment.patient.userId,
          hospitalId: appointment.hospitalId,
          type: 'APPOINTMENT_CANCELLED',
          severity: 'WARNING',
          title: 'Appointment cancelled',
          message: `Your appointment on ${appointment.scheduledAt.toLocaleString('en-IN')} was cancelled.${note ? ` Reason: ${note}` : ''}`,
          link: `/appointments?focus=${id}`,
        });
      }
      await this.notifications.create({
        userId: appointment.doctor.user.id,
        hospitalId: appointment.hospitalId,
        type: 'APPOINTMENT_CANCELLED',
        severity: 'WARNING',
        title: 'Appointment cancelled',
        message: `${appointment.patient.firstName} ${appointment.patient.lastName} cancelled the ${appointment.scheduledAt.toLocaleString('en-IN')} appointment.`,
        link: `/appointments?focus=${id}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: appointment.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'Appointment',
      entityId: id,
      description: `Appointment status ${appointment.status} -> ${status}`,
      metadata: { note },
    });
    return updated;
  }

  async checkIn(user: AuthUser, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { ...this.scopedWhere(user, {}), id },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (([AppointmentStatus.CANCELLED, AppointmentStatus.COMPLETED] as AppointmentStatus[]).includes(appointment.status)) {
      throw new BadRequestException('This appointment cannot be checked in');
    }
    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        checkedInAt: new Date(),
        status: appointment.status === AppointmentStatus.PENDING ? AppointmentStatus.CONFIRMED : appointment.status,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: appointment.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'Appointment',
      entityId: id,
      description: 'Patient checked in',
    });
    return updated;
  }

  async remove(user: AuthUser, id: string) {
    return this.setStatus(user, id, AppointmentStatus.CANCELLED, 'Cancelled by staff');
  }

  async slots(user: AuthUser, doctorId: string, date: string) {
    return this.doctors.availability(user, doctorId, date);
  }

  async todaySummary(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const where: Prisma.AppointmentWhereInput = {
      ...scope,
      scheduledAt: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
    };
    if (user.role === Role.DOCTOR) {
      if (!user.doctorId) throw new ForbiddenException('No doctor profile linked');
      where.doctorId = user.doctorId;
    }
    const [grouped, upcoming] = await this.prisma.$transaction([
      this.prisma.appointment.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
      this.prisma.appointment.findMany({
        where: { ...where, scheduledAt: { gte: new Date() } },
        include: {
          patient: { select: { id: true, firstName: true, lastName: true, patientCode: true, phone: true } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
      }),
    ]);
    const counts = grouped.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = (row._count as { _all: number })._all;
      return acc;
    }, {});
    return {
      date: new Date().toISOString().slice(0, 10),
      counts,
      total: grouped.reduce((sum, row) => sum + (row._count as { _all: number })._all, 0),
      upcoming,
    };
  }
}
