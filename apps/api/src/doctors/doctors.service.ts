import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { AuthUser } from '../common/types';
import {
  endOfDay,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  startOfDay,
  temporaryPassword,
  tenantScope,
} from '../common/utils';
import {
  addMinutes,
  dateAtMinutes,
  formatSlotLabel,
  overlaps,
  parseDateOnly,
  parseTimeToMinutes,
} from '../common/scheduling';

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  private userSelect = {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    avatarUrl: true,
    isActive: true,
    lastLoginAt: true,
  } as const;

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.DoctorWhereInput = {
      ...tenantScope(user, query.hospitalId),
      deletedAt: null,
    };
    if (query.departmentId) where.departmentId = query.departmentId;
    if (query.isActive === 'false') where.isActive = false;
    else where.isActive = true;
    if (query.search) {
      where.OR = [
        { specialization: { contains: query.search, mode: 'insensitive' } },
        { user: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { user: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { user: { email: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.doctor.findMany({
        where,
        include: {
          user: { select: this.userSelect },
          department: { select: { id: true, name: true, code: true } },
          schedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
          _count: { select: { appointments: true, prescriptions: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.doctor.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async options(user: AuthUser, query: Record<string, string | undefined>) {
    const doctors = await this.prisma.doctor.findMany({
      where: {
        ...tenantScope(user, query.hospitalId),
        deletedAt: null,
        isActive: true,
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      select: {
        id: true,
        specialization: true,
        consultationFee: true,
        isAvailable: true,
        department: { select: { id: true, name: true } },
        user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      },
      orderBy: { user: { firstName: 'asc' } },
      take: 500,
    });
    return doctors;
  }

  async get(user: AuthUser, id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
      include: {
        user: { select: this.userSelect },
        department: true,
        schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        _count: { select: { appointments: true, prescriptions: true, medicalRecords: true } },
      },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const [today, upcoming, completed] = await this.prisma.$transaction([
      this.prisma.appointment.count({
        where: {
          doctorId: id,
          scheduledAt: { gte: startOfDay(new Date()), lte: endOfDay(new Date()) },
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        },
      }),
      this.prisma.appointment.count({
        where: { doctorId: id, scheduledAt: { gte: new Date() }, status: { in: ['PENDING', 'CONFIRMED'] } },
      }),
      this.prisma.appointment.count({ where: { doctorId: id, status: 'COMPLETED' } }),
    ]);
    return { ...doctor, stats: { today, upcoming, completed } };
  }

  async me(user: AuthUser) {
    if (!user.doctorId) throw new NotFoundException('No doctor profile is linked to this account');
    return this.get(user, user.doctorId);
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const emailTaken = await this.prisma.user.findFirst({ where: { email: dto.email } });
    if (emailTaken) throw new BadRequestException('An account with this email already exists');
    const department = await this.prisma.department.findFirst({
      where: { id: dto.departmentId, hospitalId, deletedAt: null },
    });
    if (!department) throw new BadRequestException('Selected department does not belong to this hospital');

    const password = dto.password || temporaryPassword();
    const passwordHash = await this.auth.hashPassword(password);

    const doctor = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.create({
        data: {
          hospitalId,
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone || null,
          role: 'DOCTOR',
          designation: `Consultant - ${department.name}`,
          emailVerified: true,
        },
      });
      const created = await tx.doctor.create({
        data: {
          hospitalId,
          userId: account.id,
          departmentId: dto.departmentId,
          specialization: dto.specialization,
          qualifications: dto.qualifications,
          experienceYears: dto.experienceYears ?? 0,
          consultationFee: dto.consultationFee ?? 0,
          licenseNumber: dto.licenseNumber,
          bio: dto.bio,
          isAvailable: dto.isAvailable ?? true,
        },
        include: {
          user: { select: this.userSelect },
          department: true,
          schedules: true,
        },
      });
      if (dto.schedule?.length) {
        await tx.doctorSchedule.createMany({
          data: dto.schedule.map((item: any) => ({
            doctorId: created.id,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            endTime: item.endTime,
            slotMinutes: item.slotMinutes ?? 15,
            isActive: item.isActive ?? true,
          })),
        });
      }
      return created;
    });

    void this.mail.sendAccountCreated(
      doctor.user.email,
      doctor.user.firstName,
      'Doctor',
      dto.password ? undefined : password,
    );
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Doctor',
      entityId: doctor.id,
      description: `Doctor ${doctor.user.firstName} ${doctor.user.lastName} added`,
    });
    return { ...doctor, temporaryPassword: dto.password ? undefined : password };
  }

  async update(user: AuthUser, id: string, dto: any) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    if (dto.departmentId) {
      const department = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, hospitalId: doctor.hospitalId },
      });
      if (!department) throw new BadRequestException('Invalid department');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        dto.firstName !== undefined ||
        dto.lastName !== undefined ||
        dto.phone !== undefined ||
        dto.isActive !== undefined
      ) {
        await tx.user.update({
          where: { id: doctor.userId },
          data: {
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone,
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });
      }
      await tx.doctor.update({
        where: { id },
        data: {
          departmentId: dto.departmentId,
          specialization: dto.specialization,
          qualifications: dto.qualifications,
          experienceYears: dto.experienceYears,
          consultationFee: dto.consultationFee,
          licenseNumber: dto.licenseNumber,
          bio: dto.bio,
          isAvailable: dto.isAvailable,
          isActive: dto.isActive,
        },
      });
      return tx.doctor.findUniqueOrThrow({
        where: { id },
        include: { user: { select: this.userSelect }, department: true, schedules: true },
      });
    });

    await this.audit.log({
      userId: user.id,
      hospitalId: doctor.hospitalId,
      action: 'UPDATE',
      entity: 'Doctor',
      entityId: id,
      description: 'Doctor profile updated',
    });
    return updated;
  }

  async setSchedules(user: AuthUser, id: string, items: any[]) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    for (const item of items) {
      if (parseTimeToMinutes(item.startTime) >= parseTimeToMinutes(item.endTime)) {
        throw new BadRequestException('Schedule end time must be after the start time');
      }
    }
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.doctorSchedule.deleteMany({ where: { doctorId: id } });
      if (items.length) {
        await tx.doctorSchedule.createMany({
          data: items.map((item) => ({
            doctorId: id,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            endTime: item.endTime,
            slotMinutes: item.slotMinutes ?? 15,
            isActive: item.isActive ?? true,
          })),
        });
      }
      return tx.doctorSchedule.findMany({ where: { doctorId: id }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] });
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: doctor.hospitalId,
      action: 'UPDATE',
      entity: 'DoctorSchedule',
      entityId: id,
      description: 'Weekly schedule updated',
    });
    return result;
  }

  async availability(user: AuthUser, id: string, dateString: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
      include: { schedules: { where: { isActive: true } } },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    const date = parseDateOnly(dateString || new Date().toISOString().slice(0, 10));
    const dayOfWeek = date.getDay();
    const schedules = doctor.schedules.filter((s) => s.dayOfWeek === dayOfWeek);
    if (schedules.length === 0) return { date: date.toISOString().slice(0, 10), slots: [], message: 'No consulting hours on this day' };

    const booked = await this.prisma.appointment.findMany({
      where: {
        doctorId: id,
        scheduledAt: { gte: startOfDay(date), lte: endOfDay(date) },
        status: { in: ['PENDING', 'CONFIRMED', 'IN_PROGRESS'] },
      },
      select: { scheduledAt: true, durationMinutes: true },
    });

    const now = new Date();
    const slots: Array<{ start: string; end: string; label: string; available: boolean }> = [];
    for (const schedule of schedules) {
      const open = parseTimeToMinutes(schedule.startTime);
      const close = parseTimeToMinutes(schedule.endTime);
      const step = Math.max(5, schedule.slotMinutes || 15);
      for (let minute = open; minute + step <= close; minute += step) {
        const start = dateAtMinutes(date, minute);
        const end = addMinutes(start, step);
        if (start.getTime() < now.getTime() - 60_000) continue;
        const conflict = booked.some((a) =>
          overlaps(start, end, a.scheduledAt, addMinutes(a.scheduledAt, a.durationMinutes)),
        );
        slots.push({
          start: start.toISOString(),
          end: end.toISOString(),
          label: formatSlotLabel(start),
          available: !conflict && doctor.isAvailable,
        });
      }
    }
    return {
      date: date.toISOString().slice(0, 10),
      doctorId: id,
      consultationFee: doctor.consultationFee,
      slots: slots.sort((a, b) => a.start.localeCompare(b.start)),
    };
  }

  async remove(user: AuthUser, id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    const upcoming = await this.prisma.appointment.count({
      where: { doctorId: id, scheduledAt: { gte: new Date() }, status: { in: ['PENDING', 'CONFIRMED'] } },
    });
    if (upcoming > 0) {
      throw new BadRequestException('Reassign or cancel upcoming appointments before deactivating this doctor');
    }
    await this.prisma.$transaction([
      this.prisma.doctor.update({ where: { id }, data: { deletedAt: new Date(), isActive: false, isAvailable: false } }),
      this.prisma.user.update({ where: { id: doctor.userId }, data: { isActive: false } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: doctor.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: doctor.hospitalId,
      action: 'DELETE',
      entity: 'Doctor',
      entityId: id,
      description: 'Doctor deactivated',
    });
    return { success: true };
  }
}
