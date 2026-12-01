import { Injectable, NotFoundException } from '@nestjs/common';
import {
  NotificationSeverity,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';
import { AuthUser } from '../common/types';
import { normalizePagination, paginationMeta } from '../common/utils';

export interface NotifyInput {
  userId: string;
  hospitalId?: string | null;
  type: NotificationType;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async create(input: NotifyInput) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        hospitalId: input.hospitalId ?? null,
        type: input.type,
        severity: input.severity ?? NotificationSeverity.INFO,
        title: input.title,
        message: input.message,
        link: input.link,
      },
    });
    this.gateway.emitToUser(input.userId, 'notification', notification);
    return notification;
  }

  /** Broadcast to every active user holding one of the given roles in a hospital. */
  async notifyRoles(
    hospitalId: string,
    roles: Role[],
    payload: Omit<NotifyInput, 'userId' | 'hospitalId'>,
  ) {
    const users = await this.prisma.user.findMany({
      where: { hospitalId, role: { in: roles }, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (users.length === 0) return 0;
    await this.prisma.notification.createMany({
      data: users.map((u) => ({
        hospitalId,
        userId: u.id,
        type: payload.type,
        severity: payload.severity ?? NotificationSeverity.INFO,
        title: payload.title,
        message: payload.message,
        link: payload.link,
      })),
    });
    for (const u of users) {
      this.gateway.emitToUser(u.id, 'notification', { ...payload, createdAt: new Date().toISOString() });
    }
    return users.length;
  }

  async notifyUserByRole(
    hospitalId: string,
    role: Role,
    payload: Omit<NotifyInput, 'userId' | 'hospitalId'>,
  ) {
    return this.notifyRoles(hospitalId, [role], payload);
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.NotificationWhereInput = { userId: user.id };
    if (query.unread === 'true') where.isRead = false;
    if (query.type) where.type = query.type as NotificationType;
    const [data, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);
    return { data, meta: { ...paginationMeta(total, page, pageSize), unread } };
  }

  async unreadCount(user: AuthUser) {
    const count = await this.prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });
    return { count };
  }

  async markRead(user: AuthUser, id: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { isRead: true },
    });
    if (result.count === 0) throw new NotFoundException('Notification not found');
    return { success: true };
  }

  async markAllRead(user: AuthUser) {
    const result = await this.prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
    return { success: true, updated: result.count };
  }
}
