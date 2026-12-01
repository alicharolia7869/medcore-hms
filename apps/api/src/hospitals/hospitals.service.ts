import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthService } from '../auth/auth.service';
import { AuthUser } from '../common/types';
import {
  endOfDay,
  generateCode,
  normalizePagination,
  paginationMeta,
  startOfDay,
  temporaryPassword,
  toNumber,
} from '../common/utils';

@Injectable()
export class HospitalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly auth: AuthService,
  ) {}

  private assertSuper(user: AuthUser) {
    if (user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only the platform super admin can manage hospitals');
    }
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.HospitalWhereInput = { deletedAt: null };
    if (user.role !== Role.SUPER_ADMIN) {
      where.id = user.hospitalId ?? '__none__';
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.status) where.status = query.status as any;
    if (query.plan) where.subscription = { plan: query.plan as any };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.hospital.findMany({
        where,
        include: {
          subscription: true,
          _count: {
            select: { patients: true, doctors: true, users: true, appointments: true, departments: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.hospital.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    if (user.role !== Role.SUPER_ADMIN && user.hospitalId !== id) {
      throw new ForbiddenException('Cross-hospital access is not permitted');
    }
    const hospital = await this.prisma.hospital.findFirst({
      where: { id, deletedAt: null },
      include: {
        subscription: true,
        departments: { where: { deletedAt: null }, include: { _count: { select: { doctors: true } } } },
        _count: {
          select: { patients: true, doctors: true, users: true, appointments: true, departments: true },
        },
      },
    });
    if (!hospital) throw new NotFoundException('Hospital not found');
    return hospital;
  }

  async create(user: AuthUser, dto: any) {
    this.assertSuper(user);
    const emailTaken = await this.prisma.user.findFirst({ where: { email: dto.adminEmail } });
    if (emailTaken) throw new BadRequestException('An account with the administrator email already exists');

    const password = dto.adminPassword || temporaryPassword();
    const passwordHash = await this.auth.hashPassword(password);
    let slug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'hospital';
    if (await this.prisma.hospital.findUnique({ where: { slug } })) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const hospital = await this.prisma.$transaction(async (tx) => {
      const created = await tx.hospital.create({
        data: {
          name: dto.name,
          slug,
          code: generateCode('H', 5).replace('-', ''),
          email: dto.email,
          phone: dto.phone,
          line1: dto.line1,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          country: dto.country ?? 'India',
          timezone: dto.timezone ?? 'Asia/Kolkata',
          currency: dto.currency ?? 'INR',
          status: 'VERIFIED',
          verifiedAt: new Date(),
          settings: {},
          subscription: {
            create: {
              plan: dto.plan ?? 'TRIAL',
              status: dto.plan && dto.plan !== 'TRIAL' ? 'ACTIVE' : 'TRIALING',
              priceMonthly: dto.plan === 'ENTERPRISE' ? 49999 : dto.plan === 'PROFESSIONAL' ? 19999 : dto.plan === 'STARTER' ? 7999 : 0,
              seats: 25,
            },
          },
          departments: {
            create: [
              { name: 'General Medicine', code: 'GEN' },
              { name: 'Cardiology', code: 'CARD' },
              { name: 'Pediatrics', code: 'PED' },
              { name: 'Laboratory', code: 'LAB' },
            ],
          },
        },
        include: { subscription: true },
      });
      await tx.user.create({
        data: {
          hospitalId: created.id,
          email: dto.adminEmail,
          passwordHash,
          firstName: dto.adminFirstName,
          lastName: dto.adminLastName,
          role: 'HOSPITAL_ADMIN',
          designation: 'Hospital Administrator',
          emailVerified: true,
        },
      });
      return created;
    });

    await this.audit.log({
      userId: user.id,
      hospitalId: hospital.id,
      action: 'CREATE',
      entity: 'Hospital',
      entityId: hospital.id,
      description: `Hospital ${hospital.name} onboarded by super admin`,
    });

    return { hospital, temporaryPassword: dto.adminPassword ? undefined : password };
  }

  async update(user: AuthUser, id: string, dto: any) {
    if (user.role !== Role.SUPER_ADMIN && (user.hospitalId !== id || user.role !== Role.HOSPITAL_ADMIN)) {
      throw new ForbiddenException('You cannot update this hospital');
    }
    await this.get(user, id);
    const hospital = await this.prisma.hospital.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        line1: dto.line1,
        line2: dto.line2,
        city: dto.city,
        state: dto.state,
        postalCode: dto.postalCode,
        country: dto.country,
        website: dto.website,
        logoUrl: dto.logoUrl,
        timezone: dto.timezone,
        currency: dto.currency,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: id,
      action: 'UPDATE',
      entity: 'Hospital',
      entityId: id,
      description: 'Hospital profile updated',
    });
    return hospital;
  }

  async setStatus(user: AuthUser, id: string, status: 'VERIFIED' | 'SUSPENDED' | 'PENDING') {
    this.assertSuper(user);
    const hospital = await this.prisma.hospital.findUnique({ where: { id } });
    if (!hospital) throw new NotFoundException('Hospital not found');
    const updated = await this.prisma.hospital.update({
      where: { id },
      data: {
        status,
        verifiedAt: status === 'VERIFIED' ? new Date() : hospital.verifiedAt,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: id,
      action: 'STATUS_CHANGE',
      entity: 'Hospital',
      entityId: id,
      description: `Hospital status changed to ${status}`,
    });
    if (status === 'VERIFIED') {
      await this.notifications.notifyRoles(id, [Role.HOSPITAL_ADMIN], {
        type: 'SYSTEM',
        severity: 'SUCCESS',
        title: 'Hospital verified',
        message: `${hospital.name} is now verified on MedCore HMS.`,
        link: '/settings',
      });
    }
    if (status === 'SUSPENDED') {
      await this.notifications.notifyRoles(id, [Role.HOSPITAL_ADMIN], {
        type: 'SYSTEM',
        severity: 'CRITICAL',
        title: 'Hospital suspended',
        message: 'Access has been suspended by the platform administrator.',
        link: '/settings',
      });
    }
    return updated;
  }

  async updateSubscription(user: AuthUser, id: string, dto: any) {
    this.assertSuper(user);
    const subscription = await this.prisma.subscription.upsert({
      where: { hospitalId: id },
      create: {
        hospitalId: id,
        plan: dto.plan,
        status: dto.status,
        priceMonthly: dto.priceMonthly,
        seats: dto.seats,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        notes: dto.notes,
      },
      update: {
        plan: dto.plan,
        status: dto.status,
        priceMonthly: dto.priceMonthly,
        seats: dto.seats,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        notes: dto.notes,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: id,
      action: 'UPDATE',
      entity: 'Subscription',
      entityId: subscription.id,
      description: `Subscription set to ${dto.plan} / ${dto.status}`,
    });
    return subscription;
  }

  async remove(user: AuthUser, id: string) {
    this.assertSuper(user);
    await this.prisma.$transaction([
      this.prisma.hospital.update({
        where: { id },
        data: { deletedAt: new Date(), status: 'SUSPENDED' },
      }),
      this.prisma.user.updateMany({ where: { hospitalId: id }, data: { isActive: false } }),
      this.prisma.refreshToken.updateMany({
        where: { user: { hospitalId: id }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: id,
      action: 'DELETE',
      entity: 'Hospital',
      entityId: id,
      description: 'Hospital archived',
    });
    return { success: true };
  }

  async platformStats(user: AuthUser) {
    this.assertSuper(user);
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const [
      hospitals,
      verified,
      pending,
      patients,
      doctors,
      activeSubscriptions,
      appointmentsToday,
      revenueMonth,
      recentHospitals,
    ] = await this.prisma.$transaction([
      this.prisma.hospital.count({ where: { deletedAt: null } }),
      this.prisma.hospital.count({ where: { status: 'VERIFIED', deletedAt: null } }),
      this.prisma.hospital.count({ where: { status: 'PENDING', deletedAt: null } }),
      this.prisma.patient.count({ where: { deletedAt: null } }),
      this.prisma.doctor.count({ where: { deletedAt: null, isActive: true } }),
      this.prisma.subscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.appointment.count({
        where: { scheduledAt: { gte: startOfDay(today), lte: endOfDay(today) } },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'SUCCESS', paidAt: { gte: monthStart } },
        _sum: { amount: true },
      }),
      this.prisma.hospital.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { subscription: true, _count: { select: { patients: true, doctors: true } } },
      }),
    ]);

    const planRows = await this.prisma.subscription.groupBy({
      by: ['plan'],
      _count: { _all: true },
      _sum: { priceMonthly: true },
    });

    return {
      cards: {
        hospitals,
        verifiedHospitals: verified,
        pendingHospitals: pending,
        patients,
        doctors,
        activeSubscriptions,
        appointmentsToday,
        revenueMonth: toNumber(revenueMonth._sum.amount),
      },
      planBreakdown: planRows.map((row) => ({
        plan: row.plan,
        count: row._count._all,
        mrr: toNumber(row._sum.priceMonthly),
      })),
      recentHospitals,
    };
  }
}
