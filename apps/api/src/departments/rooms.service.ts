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
  toNumber,
} from '../common/utils';

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.RoomWhereInput = {
      ...tenantScope(user, query.hospitalId),
      isActive: true,
    };
    if (query.search) {
      where.OR = [
        { roomNumber: { contains: query.search, mode: 'insensitive' } },
        { ward: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.ward) where.ward = query.ward;
    if (query.status) where.status = query.status as any;
    if (query.type) where.type = query.type as any;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.room.findMany({ where, orderBy: [{ ward: 'asc' }, { roomNumber: 'asc' }], skip, take }),
      this.prisma.room.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async summary(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const rows = await this.prisma.room.findMany({ where: { ...scope, isActive: true } });
    const capacity = rows.reduce((sum, r) => sum + r.capacity, 0);
    const occupied = rows.reduce((sum, r) => sum + r.occupiedBeds, 0);
    return {
      totalRooms: rows.length,
      capacity,
      occupied,
      availableBeds: Math.max(0, capacity - occupied),
      occupancyRate: capacity ? Math.round((occupied / capacity) * 100) : 0,
      byWard: Object.entries(
        rows.reduce<Record<string, { capacity: number; occupied: number; rooms: number }>>((acc, room) => {
          acc[room.ward] = acc[room.ward] || { capacity: 0, occupied: 0, rooms: 0 };
          acc[room.ward].capacity += room.capacity;
          acc[room.ward].occupied += room.occupiedBeds;
          acc[room.ward].rooms += 1;
          return acc;
        }, {}),
      ).map(([ward, v]) => ({ ward, ...v })),
    };
  }

  async create(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const room = await this.prisma.room.create({
      data: {
        hospitalId,
        roomNumber: dto.roomNumber,
        ward: dto.ward,
        type: dto.type,
        capacity: dto.capacity,
        dailyRate: dto.dailyRate,
        status: dto.status ?? 'AVAILABLE',
        notes: dto.notes,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Room',
      entityId: room.id,
      description: `Room ${room.roomNumber} created`,
    });
    return room;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const room = await this.prisma.room.findFirst({ where: { id, ...tenantScope(user) } });
    if (!room) throw new NotFoundException('Room not found');
    return this.prisma.room.update({
      where: { id },
      data: {
        roomNumber: dto.roomNumber,
        ward: dto.ward,
        type: dto.type,
        capacity: dto.capacity,
        dailyRate: dto.dailyRate,
        status: dto.status,
        notes: dto.notes,
      },
    });
  }

  async setOccupancy(user: AuthUser, id: string, occupiedBeds: number) {
    const room = await this.prisma.room.findFirst({ where: { id, ...tenantScope(user) } });
    if (!room) throw new NotFoundException('Room not found');
    if (occupiedBeds > room.capacity) throw new BadRequestException('Occupied beds exceed room capacity');
    const updated = await this.prisma.room.update({
      where: { id },
      data: {
        occupiedBeds,
        status: occupiedBeds >= room.capacity ? 'OCCUPIED' : room.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE',
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: room.hospitalId,
      action: 'UPDATE',
      entity: 'Room',
      entityId: id,
      description: `Room ${room.roomNumber} occupancy set to ${occupiedBeds}/${room.capacity}`,
      metadata: { occupiedBeds },
    });
    return updated;
  }

  async remove(user: AuthUser, id: string) {
    const room = await this.prisma.room.findFirst({ where: { id, ...tenantScope(user) } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.occupiedBeds > 0) throw new BadRequestException('Discharge patients before removing this room');
    await this.prisma.room.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }

  async revenuePotential(user: AuthUser, hospitalId?: string) {
    const rooms = await this.prisma.room.findMany({
      where: { ...tenantScope(user, hospitalId), isActive: true },
    });
    return {
      occupiedDailyRevenue: rooms.reduce((sum, r) => sum + r.occupiedBeds * toNumber(r.dailyRate), 0),
    };
  }
}
