import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePagination, paginationMeta } from '../common/utils';
import { AuthUser } from '../common/types';

export interface AuditInput {
  userId?: string | null;
  hospitalId?: string | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  description?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Audit writing must never break the business transaction. */
  async log(input: AuditInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: input.userId ?? null,
          hospitalId: input.hospitalId ?? null,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId ?? null,
          description: input.description,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: input.metadata,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to write audit log: ${(error as Error).message}`);
    }
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.AuditLogWhereInput = {};
    if (user.role !== 'SUPER_ADMIN') where.hospitalId = user.hospitalId;
    else if (query.hospitalId) where.hospitalId = query.hospitalId;
    if (query.action) where.action = query.action as AuditAction;
    if (query.entity) where.entity = query.entity;
    if (query.search) {
      where.OR = [
        { description: { contains: query.search, mode: 'insensitive' } },
        { entityId: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, firstName: true, lastName: true, role: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data: rows, meta: paginationMeta(total, page, pageSize) };
  }
}
