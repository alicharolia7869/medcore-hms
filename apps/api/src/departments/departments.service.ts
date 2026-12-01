import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types';
import {
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  tenantScope,
} from '../common/utils';

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.DepartmentWhereInput = {
      ...tenantScope(user, query.hospitalId),
      deletedAt: null,
    };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.isActive === 'true') where.isActive = true;
    if (query.hospitalId && user.role !== 'SUPER_ADMIN') {
      resolveHospitalId(user, query.hospitalId);
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.department.findMany({
        where,
        include: {
          _count: { select: { doctors: { where: { deletedAt: null } }, appointments: true } },
        },
        orderBy: { name: 'asc' },
        skip,
        take,
      }),
      this.prisma.department.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const department = await this.prisma.department.findFirst({
      where: { id, ...tenantScope(user) },
      include: {
        doctors: {
          where: { deletedAt: null },
          include: { user: { select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true } } },
        },
        _count: { select: { appointments: true } },
      },
    });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const code =
      dto.code?.toUpperCase() ||
      dto.name
        .split(/\s+/)
        .map((w: string) => w[0])
        .join('')
        .slice(0, 4)
        .toUpperCase();
    const exists = await this.prisma.department.findFirst({
      where: { hospitalId, code },
    });
    if (exists) throw new BadRequestException('A department with this code already exists');
    const department = await this.prisma.department.create({
      data: {
        hospitalId,
        name: dto.name,
        code,
        description: dto.description,
        location: dto.location,
        phone: dto.phone,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Department',
      entityId: department.id,
      description: `Department ${department.name} created`,
    });
    return department;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const department = await this.prisma.department.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!department) throw new NotFoundException('Department not found');
    const updated = await this.prisma.department.update({
      where: { id },
      data: {
        name: dto.name,
        code: dto.code?.toUpperCase(),
        description: dto.description,
        location: dto.location,
        phone: dto.phone,
        isActive: dto.isActive,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: department.hospitalId,
      action: 'UPDATE',
      entity: 'Department',
      entityId: id,
      description: `Department ${updated.name} updated`,
    });
    return updated;
  }

  async remove(user: AuthUser, id: string) {
    const department = await this.prisma.department.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!department) throw new NotFoundException('Department not found');
    const doctors = await this.prisma.doctor.count({ where: { departmentId: id, deletedAt: null } });
    if (doctors > 0) {
      throw new BadRequestException('Reassign doctors before archiving this department');
    }
    await this.prisma.department.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: department.hospitalId,
      action: 'DELETE',
      entity: 'Department',
      entityId: id,
      description: `Department ${department.name} archived`,
    });
    return { success: true };
  }
}
