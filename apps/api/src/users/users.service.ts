import {
  BadRequestException,
  ForbiddenException,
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
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  temporaryPassword,
  tenantScope,
} from '../common/utils';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.UserWhereInput = {
      ...tenantScope(user, query.hospitalId),
      deletedAt: null,
      role: { notIn: ['PATIENT', 'SUPER_ADMIN'] },
    };
    if (query.role && query.role !== 'PATIENT' && query.role !== 'SUPER_ADMIN') where.role = query.role as any;
    if (query.isActive === 'false') where.isActive = false;
    if (query.isActive === 'true') where.isActive = true;
    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          hospitalId: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          designation: true,
          avatarUrl: true,
          isActive: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
          doctor: {
            select: {
              id: true,
              specialization: true,
              consultationFee: true,
              isActive: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async roleSummary(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const rows = await this.prisma.user.groupBy({
      by: ['role'],
      where: { ...scope, deletedAt: null, isActive: true, role: { notIn: ['PATIENT', 'SUPER_ADMIN'] } },
      _count: { _all: true },
      orderBy: { role: 'asc' },
    });
    return rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.role] = (row._count as { _all: number })._all;
      return acc;
    }, {});
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const exists = await this.prisma.user.findFirst({ where: { email: dto.email } });
    if (exists) throw new BadRequestException('An account with this email already exists');

    const password = dto.password || temporaryPassword();
    const passwordHash = await this.auth.hashPassword(password);
    const created = await this.prisma.user.create({
      data: {
        hospitalId,
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone || null,
        role: dto.role,
        designation: dto.designation || null,
        emailVerified: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        designation: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (dto.sendWelcomeEmail !== false) {
      void this.mail.sendAccountCreated(
        created.email,
        created.firstName,
        created.role.replaceAll('_', ' '),
        dto.password ? undefined : password,
      );
    }
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'User',
      entityId: created.id,
      description: `Staff account created (${created.role})`,
    });
    return { ...created, temporaryPassword: dto.password ? undefined : password };
  }

  private async findStaff(user: AuthUser, id: string) {
    const staff = await this.prisma.user.findFirst({
      where: { id, ...tenantScope(user), role: { notIn: ['PATIENT', 'SUPER_ADMIN'] }, deletedAt: null },
    });
    if (!staff) throw new NotFoundException('Staff member not found');
    return staff;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const staff = await this.findStaff(user, id);
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        designation: dto.designation,
        isActive: dto.isActive,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        designation: true,
        isActive: true,
      },
    });
    if (dto.isActive === false) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: staff.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      description: `Staff profile updated for ${staff.email}`,
    });
    return updated;
  }

  async setActive(user: AuthUser, id: string, isActive: boolean) {
    if (user.id === id) throw new BadRequestException('You cannot change the status of your own account');
    const staff = await this.findStaff(user, id);
    if (staff.role === 'HOSPITAL_ADMIN' && !isActive) {
      const admins = await this.prisma.user.count({
        where: { hospitalId: staff.hospitalId, role: 'HOSPITAL_ADMIN', isActive: true, deletedAt: null },
      });
      if (admins <= 1) throw new BadRequestException('At least one hospital administrator must remain active');
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, isActive: true, email: true },
    });
    if (!isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: staff.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'User',
      entityId: id,
      description: `Staff ${isActive ? 'activated' : 'deactivated'}`,
    });
    return updated;
  }

  async resetPassword(user: AuthUser, id: string, providedPassword?: string) {
    const staff = await this.findStaff(user, id);
    if (staff.role === 'HOSPITAL_ADMIN' && user.role !== 'SUPER_ADMIN' && staff.id !== user.id) {
      throw new ForbiddenException('Only a super admin can reset another administrator password');
    }
    const password = providedPassword || temporaryPassword();
    const passwordHash = await this.auth.hashPassword(password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    void this.mail.sendAccountCreated(staff.email, staff.firstName, staff.role.replaceAll('_', ' '), password);
    await this.audit.log({
      userId: user.id,
      hospitalId: staff.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      description: 'Staff password reset by administrator',
    });
    return { success: true, temporaryPassword: providedPassword ? undefined : password };
  }

  async remove(user: AuthUser, id: string) {
    if (user.id === id) throw new BadRequestException('You cannot delete your own account');
    const staff = await this.findStaff(user, id);
    if (staff.role === 'HOSPITAL_ADMIN') {
      const admins = await this.prisma.user.count({
        where: { hospitalId: staff.hospitalId, role: 'HOSPITAL_ADMIN', isActive: true, deletedAt: null },
      });
      if (admins <= 1) throw new BadRequestException('At least one hospital administrator must remain active');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      ...(staff.role === 'DOCTOR'
        ? [this.prisma.doctor.updateMany({ where: { userId: id }, data: { deletedAt: new Date(), isActive: false } })]
        : []),
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: staff.hospitalId,
      action: 'DELETE',
      entity: 'User',
      entityId: id,
      description: `Staff account archived (${staff.email})`,
    });
    return { success: true };
  }
}
