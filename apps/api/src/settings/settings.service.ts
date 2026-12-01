import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, DEFAULT_HOSPITAL_SETTINGS, HospitalSettings } from '../common/types';
import { decryptSecret, encryptSecret } from '../common/crypto';
import {
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  settingsOf,
  toNumber,
} from '../common/utils';

interface StoredGateways {
  stripe?: { secretKey?: string; publishableKey?: string; webhookSecret?: string };
  razorpay?: { keyId?: string; keySecret?: string; webhookSecret?: string };
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private assertAdmin(user: AuthUser) {
    if (!([Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN] as Role[]).includes(user.role)) {
      throw new ForbiddenException('Only hospital administrators can manage settings');
    }
  }

  private gatewaysOf(settings: unknown): StoredGateways {
    if (!settings || typeof settings !== 'object') return {};
    return ((settings as Record<string, unknown>).gateways as StoredGateways) ?? {};
  }

  private publicGateways(settings: unknown) {
    const gateways = this.gatewaysOf(settings);
    return {
      stripe: {
        configured: Boolean(gateways.stripe?.secretKey),
        publishableKey: gateways.stripe?.publishableKey ?? '',
        webhookConfigured: Boolean(gateways.stripe?.webhookSecret),
      },
      razorpay: {
        configured: Boolean(gateways.razorpay?.keyId && gateways.razorpay?.keySecret),
        keyId: gateways.razorpay?.keyId ?? '',
        webhookConfigured: Boolean(gateways.razorpay?.webhookSecret),
      },
    };
  }

  async get(user: AuthUser, requestedHospitalId?: string) {
    this.assertAdmin(user);
    const hospitalId = resolveHospitalId(user, requestedHospitalId);
    const hospital = await this.prisma.hospital.findFirst({
      where: { id: hospitalId, deletedAt: null },
      include: {
        subscription: true,
        _count: {
          select: {
            users: true,
            doctors: true,
            patients: true,
            departments: true,
            appointments: true,
            rooms: true,
          },
        },
      },
    });
    if (!hospital) throw new NotFoundException('Hospital not found');
    const settings = settingsOf(hospital.settings);
    return {
      hospital: {
        id: hospital.id,
        name: hospital.name,
        slug: hospital.slug,
        code: hospital.code,
        email: hospital.email,
        phone: hospital.phone,
        line1: hospital.line1,
        line2: hospital.line2,
        city: hospital.city,
        state: hospital.state,
        postalCode: hospital.postalCode,
        country: hospital.country,
        website: hospital.website,
        logoUrl: hospital.logoUrl,
        status: hospital.status,
        timezone: hospital.timezone,
        currency: hospital.currency,
        createdAt: hospital.createdAt,
        verifiedAt: hospital.verifiedAt,
      },
      settings,
      gateways: this.publicGateways(hospital.settings),
      subscription: hospital.subscription,
      counts: hospital._count,
    };
  }

  async update(user: AuthUser, dto: any) {
    this.assertAdmin(user);
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const hospital = await this.prisma.hospital.findFirst({ where: { id: hospitalId, deletedAt: null } });
    if (!hospital) throw new NotFoundException('Hospital not found');

    const current = settingsOf(hospital.settings);
    const nextSettings: HospitalSettings = {
      ...current,
      ...(dto.settings ?? {}),
      workingHours: {
        ...current.workingHours,
        ...(dto.settings?.workingHours ?? {}),
      },
    };
    if (nextSettings.workingHours.start >= nextSettings.workingHours.end) {
      throw new BadRequestException('Working hours start must be before the end time');
    }
    const existing = (hospital.settings && typeof hospital.settings === 'object'
      ? (hospital.settings as Record<string, unknown>)
      : {}) as Record<string, unknown>;

    const updated = await this.prisma.hospital.update({
      where: { id: hospitalId },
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
        currency: dto.currency?.toUpperCase(),
        settings: { ...existing, ...nextSettings } as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'UPDATE',
      entity: 'Hospital',
      entityId: hospitalId,
      description: 'Hospital profile / preferences updated',
      metadata: { changed: Object.keys(dto) },
    });
    return {
      hospital: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        line1: updated.line1,
        line2: updated.line2,
        city: updated.city,
        state: updated.state,
        postalCode: updated.postalCode,
        country: updated.country,
        website: updated.website,
        logoUrl: updated.logoUrl,
        timezone: updated.timezone,
        currency: updated.currency,
      },
      settings: settingsOf(updated.settings),
    };
  }

  async saveGatewayKeys(user: AuthUser, dto: any) {
    this.assertAdmin(user);
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const hospital = await this.prisma.hospital.findFirst({ where: { id: hospitalId, deletedAt: null } });
    if (!hospital) throw new NotFoundException('Hospital not found');

    const existing = (hospital.settings && typeof hospital.settings === 'object'
      ? (hospital.settings as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const gateways = { ...(existing.gateways as StoredGateways | undefined) };

    if (dto.provider === 'stripe') {
      gateways.stripe = {
        ...gateways.stripe,
        ...(dto.secretKey ? { secretKey: encryptSecret(dto.secretKey) } : {}),
        ...(dto.publishableKey !== undefined ? { publishableKey: dto.publishableKey } : {}),
        ...(dto.webhookSecret ? { webhookSecret: encryptSecret(dto.webhookSecret) } : {}),
      };
    } else {
      gateways.razorpay = {
        ...gateways.razorpay,
        ...(dto.keyId !== undefined ? { keyId: dto.keyId } : {}),
        ...(dto.keySecret ? { keySecret: encryptSecret(dto.keySecret) } : {}),
        ...(dto.webhookSecret ? { webhookSecret: encryptSecret(dto.webhookSecret) } : {}),
      };
    }

    const settings = { ...settingsOf(hospital.settings), ...(existing as object) };
    const updated = await this.prisma.hospital.update({
      where: { id: hospitalId },
      data: {
        settings: { ...settings, gateways } as unknown as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'UPDATE',
      entity: 'Hospital',
      entityId: hospitalId,
      description: `${dto.provider} gateway credentials updated`,
    });
    return this.publicGateways(updated.settings);
  }

  async clearGatewayKeys(user: AuthUser, provider: 'stripe' | 'razorpay', hospitalIdParam?: string) {
    this.assertAdmin(user);
    const hospitalId = resolveHospitalId(user, hospitalIdParam);
    const hospital = await this.prisma.hospital.findFirst({ where: { id: hospitalId, deletedAt: null } });
    if (!hospital) throw new NotFoundException('Hospital not found');
    const existing = (hospital.settings && typeof hospital.settings === 'object'
      ? (hospital.settings as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const gateways = { ...(existing.gateways as StoredGateways | undefined) };
    delete gateways[provider];
    const updated = await this.prisma.hospital.update({
      where: { id: hospitalId },
      data: { settings: { ...existing, gateways } as Prisma.InputJsonValue },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'DELETE',
      entity: 'Hospital',
      entityId: hospitalId,
      description: `${provider} gateway credentials removed`,
    });
    return this.publicGateways(updated.settings);
  }

  /** Decrypted credentials for outbound provider calls. Never expose to clients. */
  async credentialsFor(hospitalId: string, provider: 'stripe' | 'razorpay') {
    const hospital = await this.prisma.hospital.findUnique({
      where: { id: hospitalId },
      select: { settings: true },
    });
    const gateways = this.gatewaysOf(hospital?.settings);
    try {
      if (provider === 'stripe' && gateways.stripe?.secretKey) {
        return {
          secretKey: decryptSecret(gateways.stripe.secretKey),
          publishableKey: gateways.stripe.publishableKey ?? '',
          webhookSecret: gateways.stripe.webhookSecret ? decryptSecret(gateways.stripe.webhookSecret) : '',
        };
      }
      if (provider === 'razorpay' && gateways.razorpay?.keyId && gateways.razorpay?.keySecret) {
        return {
          keyId: gateways.razorpay.keyId,
          keySecret: decryptSecret(gateways.razorpay.keySecret),
          webhookSecret: gateways.razorpay.webhookSecret ? decryptSecret(gateways.razorpay.webhookSecret) : '',
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  async listHospitals(user: AuthUser, query: Record<string, string | undefined>) {
    if (user.role !== Role.SUPER_ADMIN) throw new ForbiddenException('Super admin access required');
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.HospitalWhereInput = { deletedAt: null };
    if (query.status) where.status = query.status as any;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.hospital.findMany({
        where,
        include: {
          subscription: true,
          _count: { select: { users: true, patients: true, doctors: true, appointments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.hospital.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async platformStats(user: AuthUser) {
    if (user.role !== Role.SUPER_ADMIN) throw new ForbiddenException('Super admin access required');
    const [hospitals, activeHospitals, users, patients, appointments, revenue] = await this.prisma.$transaction([
      this.prisma.hospital.count({ where: { deletedAt: null } }),
      this.prisma.hospital.count({ where: { deletedAt: null, status: 'VERIFIED' } }),
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.patient.count({ where: { deletedAt: null } }),
      this.prisma.appointment.count(),
      this.prisma.payment.aggregate({
        where: { status: 'SUCCESS' },
        _sum: { amount: true, refundedAmount: true },
      }),
    ]);
    const plans = await this.prisma.subscription.groupBy({
      by: ['plan'],
      _count: { _all: true },
      _sum: { priceMonthly: true },
    });
    return {
      hospitals,
      activeHospitals,
      users,
      patients,
      appointments,
      grossRevenue: toNumber(revenue._sum.amount) - toNumber(revenue._sum.refundedAmount),
      plans: plans.map((p) => ({
        plan: p.plan,
        count: p._count._all,
        mrr: toNumber(p._sum.priceMonthly),
      })),
    };
  }

  async setHospitalStatus(user: AuthUser, id: string, status: any) {
    if (user.role !== Role.SUPER_ADMIN) throw new ForbiddenException('Super admin access required');
    const hospital = await this.prisma.hospital.findFirst({ where: { id, deletedAt: null } });
    if (!hospital) throw new NotFoundException('Hospital not found');
    const updated = await this.prisma.hospital.update({
      where: { id },
      data: { status, ...(status === 'VERIFIED' ? { verifiedAt: hospital.verifiedAt ?? new Date() } : {}) },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: id,
      action: 'STATUS_CHANGE',
      entity: 'Hospital',
      entityId: id,
      description: `Hospital status changed to ${status}`,
    });
    return updated;
  }

  async updateSubscription(user: AuthUser, hospitalId: string, dto: any) {
    if (user.role !== Role.SUPER_ADMIN) throw new ForbiddenException('Super admin access required');
    const hospital = await this.prisma.hospital.findFirst({ where: { id: hospitalId, deletedAt: null } });
    if (!hospital) throw new NotFoundException('Hospital not found');
    const updated = await this.prisma.subscription.upsert({
      where: { hospitalId },
      update: {
        plan: dto.plan,
        status: dto.status,
        priceMonthly: dto.priceMonthly,
        seats: dto.seats,
        endsAt: dto.endsAt,
        autoRenew: dto.autoRenew,
        notes: dto.notes,
      },
      create: {
        hospitalId,
        plan: dto.plan ?? 'TRIAL',
        status: dto.status ?? 'TRIALING',
        priceMonthly: dto.priceMonthly ?? 0,
        seats: dto.seats ?? 10,
        endsAt: dto.endsAt,
        autoRenew: dto.autoRenew ?? true,
        notes: dto.notes,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'UPDATE',
      entity: 'Subscription',
      entityId: updated.id,
      description: `Subscription updated to ${updated.plan}/${updated.status}`,
    });
    return updated;
  }
}
