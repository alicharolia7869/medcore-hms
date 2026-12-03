import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { AuthUser } from '../common/types';
import {
  calculateAge,
  dateRange,
  generateCode,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  temporaryPassword,
  tenantScope,
  toNumber,
} from '../common/utils';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  private scopedWhere(user: AuthUser, hospitalId?: string): Prisma.PatientWhereInput {
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked to this account');
      return { id: user.patientId, deletedAt: null };
    }
    return { ...tenantScope(user, hospitalId), deletedAt: null };
  }

  private decorate(patient: any) {
    return {
      ...patient,
      age: calculateAge(patient.dateOfBirth),
      allergies: patient.allergies ?? [],
    };
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query.hospitalId);

    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { patientCode: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.gender) where.gender = query.gender as any;
    if (query.status) where.status = query.status as any;
    if (query.bloodGroup) where.bloodGroup = query.bloodGroup as any;
    if (query.from || query.to) {
      where.createdAt = dateRange(query.from, query.to);
    }

    const sortBy = ['createdAt', 'firstName', 'lastName', 'patientCode', 'dateOfBirth'].includes(
      query.sortBy || '',
    )
      ? (query.sortBy as string)
      : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.patient.findMany({
        where,
        include: {
          appointments: {
            where: { status: 'COMPLETED' },
            orderBy: { scheduledAt: 'desc' },
            take: 1,
            select: { scheduledAt: true },
          },
          _count: { select: { appointments: true, medicalRecords: true, invoices: true } },
        },
        orderBy: { [sortBy]: sortOrder },
        skip,
        take,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.decorate(row)),
      meta: paginationMeta(total, page, pageSize),
    };
  }

  async options(user: AuthUser, search?: string) {
    const where = this.scopedWhere(user);
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { patientCode: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.patient.findMany({
      where,
      select: {
        id: true,
        patientCode: true,
        firstName: true,
        lastName: true,
        phone: true,
        gender: true,
        dateOfBirth: true,
        bloodGroup: true,
      },
      orderBy: { firstName: 'asc' },
      take: 50,
    });
  }

  async get(user: AuthUser, id: string) {
    // Prevent IDOR: a patient may only access their own record. The explicit `id`
    // below would otherwise override the patient restriction from scopedWhere().
    if (user.role === Role.PATIENT && id !== user.patientId) {
      throw new NotFoundException('Patient not found');
    }
    const patient = await this.prisma.patient.findFirst({
      where: { ...this.scopedWhere(user), id },
      include: {
        address: true,
        user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
        appointments: {
          orderBy: { scheduledAt: 'desc' },
          take: 10,
          include: {
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
            department: { select: { name: true } },
          },
        },
        medicalRecords: {
          where: { isVoided: false },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
        },
        prescriptions: {
          orderBy: { issuedAt: 'desc' },
          take: 5,
          include: {
            items: true,
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
        labOrders: {
          orderBy: { orderedAt: 'desc' },
          take: 5,
          include: { results: { include: { labTest: true } }, doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
        },
        invoices: {
          orderBy: { issuedAt: 'desc' },
          take: 10,
          include: { payments: { where: { status: 'SUCCESS' } } },
        },
        _count: {
          select: { appointments: true, medicalRecords: true, prescriptions: true, labOrders: true, invoices: true },
        },
      },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    const billed = patient.invoices.reduce((sum, inv) => sum + toNumber(inv.totalAmount), 0);
    const paid = patient.invoices.reduce((sum, inv) => sum + toNumber(inv.paidAmount), 0);

    return {
      ...this.decorate(patient),
      financials: {
        totalBilled: billed,
        totalPaid: paid,
        outstanding: Math.max(0, billed - paid),
      },
    };
  }

  async me(user: AuthUser) {
    if (!user.patientId) throw new NotFoundException('No patient profile linked to this account');
    return this.get(user, user.patientId);
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { code: true, name: true },
    });

    let portal: { userId: string; password: string } | null = null;
    if (dto.createPortalAccount) {
      if (!dto.email) throw new BadRequestException('An email address is required for a patient portal account');
      const existing = await this.prisma.user.findFirst({ where: { email: dto.email } });
      if (existing) throw new BadRequestException('An account with this email already exists');
      const password = dto.portalPassword || temporaryPassword();
      const passwordHash = await this.auth.hashPassword(password);
      const account = await this.prisma.user.create({
        data: {
          hospitalId,
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          role: 'PATIENT',
          emailVerified: true,
        },
      });
      portal = { userId: account.id, password };
    }

    let patient: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        patient = await this.prisma.patient.create({
          data: {
            hospitalId,
            userId: portal?.userId,
            patientCode: generateCode(`${hospital.code}-P`, 5),
            firstName: dto.firstName,
            lastName: dto.lastName,
            dateOfBirth: new Date(dto.dateOfBirth),
            gender: dto.gender,
            phone: dto.phone,
            email: dto.email || null,
            bloodGroup: dto.bloodGroup ?? 'UNKNOWN',
            maritalStatus: dto.maritalStatus,
            occupation: dto.occupation,
            emergencyContactName: dto.emergencyContactName,
            emergencyContactPhone: dto.emergencyContactPhone,
            emergencyContactRelation: dto.emergencyContactRelation,
            allergies: dto.allergies ?? [],
            medicalHistory: dto.medicalHistory,
            notes: dto.notes,
            status: dto.status ?? 'ACTIVE',
            registeredById: user.id,
            addressId: dto.address
              ? (
                  await this.prisma.address.create({
                    data: {
                      line1: dto.address.line1,
                      line2: dto.address.line2,
                      city: dto.address.city,
                      state: dto.address.state,
                      postalCode: dto.address.postalCode,
                      country: dto.address.country || 'India',
                    },
                  })
                ).id
              : undefined,
          },
          include: { address: true },
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    if (portal) {
      void this.mail.sendAccountCreated(dto.email, dto.firstName, 'Patient', dto.portalPassword ? undefined : portal.password);
      await this.notifications.create({
        userId: portal.userId,
        hospitalId,
        type: 'SYSTEM',
        severity: 'SUCCESS',
        title: 'Patient portal activated',
        message: `Your patient record at ${hospital.name} is ready. Patient ID: ${patient.patientCode}.`,
        link: '/dashboard',
      });
    }

    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Patient',
      entityId: patient.id,
      description: `Patient ${patient.firstName} ${patient.lastName} registered (${patient.patientCode})`,
    });

    return {
      ...this.decorate(patient),
      ...(portal && !dto.portalPassword ? { temporaryPassword: portal.password } : {}),
    };
  }

  async update(user: AuthUser, id: string, dto: any) {
    // Prevent IDOR: a patient may only update their own record.
    if (user.role === Role.PATIENT && id !== user.patientId) {
      throw new NotFoundException('Patient not found');
    }
    const existing = await this.prisma.patient.findFirst({
      where: { ...this.scopedWhere(user), id },
      include: { address: true },
    });
    if (!existing) throw new NotFoundException('Patient not found');

    const patient = await this.prisma.patient.update({
      where: { id },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        phone: dto.phone,
        email: dto.email,
        bloodGroup: dto.bloodGroup,
        maritalStatus: dto.maritalStatus,
        occupation: dto.occupation,
        emergencyContactName: dto.emergencyContactName,
        emergencyContactPhone: dto.emergencyContactPhone,
        emergencyContactRelation: dto.emergencyContactRelation,
        allergies: dto.allergies,
        medicalHistory: dto.medicalHistory,
        notes: dto.notes,
        status: dto.status,
        ...(dto.address
          ? {
              address: existing.address
                ? { update: dto.address }
                : { create: dto.address },
            }
          : {}),
      },
      include: { address: true },
    });

    // Keep the linked portal account name in sync.
    if (existing.userId && (dto.firstName || dto.lastName || dto.phone)) {
      await this.prisma.user.update({
        where: { id: existing.userId },
        data: { firstName: dto.firstName, lastName: dto.lastName, phone: dto.phone },
      });
    }

    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'UPDATE',
      entity: 'Patient',
      entityId: id,
      description: `Patient ${patient.firstName} ${patient.lastName} updated`,
    });
    return this.decorate(patient);
  }

  async remove(user: AuthUser, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { ...tenantScope(user), id, deletedAt: null },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    const upcoming = await this.prisma.appointment.count({
      where: { patientId: id, scheduledAt: { gte: new Date() }, status: { in: ['PENDING', 'CONFIRMED'] } },
    });
    if (upcoming > 0) {
      throw new BadRequestException('Cancel upcoming appointments before archiving this patient');
    }
    await this.prisma.$transaction([
      this.prisma.patient.update({ where: { id }, data: { deletedAt: new Date(), status: 'INACTIVE' } }),
      ...(patient.userId
        ? [
            this.prisma.user.update({ where: { id: patient.userId }, data: { isActive: false, deletedAt: new Date() } }),
            this.prisma.refreshToken.updateMany({
              where: { userId: patient.userId, revokedAt: null },
              data: { revokedAt: new Date() },
            }),
          ]
        : []),
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: patient.hospitalId,
      action: 'DELETE',
      entity: 'Patient',
      entityId: id,
      description: `Patient ${patient.patientCode} archived (clinical history preserved)`,
    });
    return { success: true };
  }

  async stats(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [total, active, newThisMonth, byGender, byBloodGroup] = await this.prisma.$transaction([
      this.prisma.patient.count({ where: { ...scope, deletedAt: null } }),
      this.prisma.patient.count({ where: { ...scope, deletedAt: null, status: 'ACTIVE' } }),
      this.prisma.patient.count({ where: { ...scope, deletedAt: null, createdAt: { gte: monthStart } } }),
      this.prisma.patient.groupBy({
        by: ['gender'],
        where: { ...scope, deletedAt: null },
        _count: { _all: true },
        orderBy: { gender: 'asc' },
      }),
      this.prisma.patient.groupBy({
        by: ['bloodGroup'],
        where: { ...scope, deletedAt: null },
        _count: { _all: true },
        orderBy: { bloodGroup: 'asc' },
      }),
    ]);
    return {
      total,
      active,
      newThisMonth,
      byGender: byGender.map((g) => ({ gender: g.gender, count: (g._count as { _all: number })._all })),
      byBloodGroup: byBloodGroup.map((g) => ({ bloodGroup: g.bloodGroup, count: (g._count as { _all: number })._all })),
    };
  }
}
