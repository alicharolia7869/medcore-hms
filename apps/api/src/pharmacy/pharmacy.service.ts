import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryTxnType,
  Prisma,
  PrescriptionStatus,
  Role,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/types';
import {
  generateCode,
  normalizePagination,
  paginationMeta,
  resolveHospitalId,
  tenantScope,
  toNumber,
} from '../common/utils';

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private decorateMedicine(medicine: any) {
    const now = new Date();
    const available = medicine.batches.filter((b: any) => b.expiryDate > now && b.quantity > 0);
    const totalStock = available.reduce((sum: number, b: any) => sum + b.quantity, 0);
    const expiredStock = medicine.batches
      .filter((b: any) => b.expiryDate <= now)
      .reduce((sum: number, b: any) => sum + b.quantity, 0);
    const nearestExpiry = available.length
      ? available.reduce((min: Date, b: any) => (b.expiryDate < min ? b.expiryDate : min), available[0].expiryDate)
      : null;
    return {
      ...medicine,
      totalStock,
      expiredStock,
      nearestExpiry,
      stockStatus: totalStock <= 0 ? 'OUT_OF_STOCK' : totalStock <= medicine.reorderLevel ? 'LOW' : 'OK',
    };
  }

  async listMedicines(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.MedicineWhereInput = {
      ...tenantScope(user, query.hospitalId),
      deletedAt: null,
    };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { genericName: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
        { manufacturer: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.category) where.category = { contains: query.category, mode: 'insensitive' };
    if (query.isActive === 'false') where.isActive = false;
    else where.isActive = true;

    const include = {
      batches: { where: { isActive: true }, orderBy: { expiryDate: 'asc' as const } },
    };

    if (query.lowStock === 'true' || query.expiring === 'true') {
      const rows = await this.prisma.medicine.findMany({
        where,
        include,
        orderBy: { name: 'asc' },
        take: 500,
      });
      const now = new Date();
      const soon = new Date(now.getTime() + Number(query.days || 30) * 86_400_000);
      const decorated = rows.map((row) => this.decorateMedicine(row));
      const filtered =
        query.lowStock === 'true'
          ? decorated.filter((m) => m.totalStock <= m.reorderLevel)
          : decorated.filter((m) =>
              m.batches.some((b: any) => b.quantity > 0 && b.expiryDate <= soon),
            );
      return {
        data: filtered.slice(skip, skip + take),
        meta: paginationMeta(filtered.length, page, pageSize),
      };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.medicine.findMany({ where, include, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.medicine.count({ where }),
    ]);
    return { data: rows.map((row) => this.decorateMedicine(row)), meta: paginationMeta(total, page, pageSize) };
  }

  async medicineOptions(user: AuthUser, search?: string) {
    const medicines = await this.prisma.medicine.findMany({
      where: {
        ...tenantScope(user),
        deletedAt: null,
        isActive: true,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { genericName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        genericName: true,
        strength: true,
        form: true,
        unit: true,
        mrp: true,
        taxPercent: true,
        batches: { where: { quantity: { gt: 0 } }, select: { quantity: true, expiryDate: true } },
      },
      orderBy: { name: 'asc' },
      take: 40,
    });
    const now = new Date();
    return medicines.map((m) => ({
      id: m.id,
      name: m.name,
      genericName: m.genericName,
      strength: m.strength,
      form: m.form,
      unit: m.unit,
      mrp: m.mrp,
      taxPercent: m.taxPercent,
      inStock: m.batches.filter((b) => b.expiryDate > now).reduce((sum, b) => sum + b.quantity, 0),
    }));
  }

  async getMedicine(user: AuthUser, id: string) {
    const medicine = await this.prisma.medicine.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
      include: {
        batches: { orderBy: { expiryDate: 'asc' } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 20, include: { batch: true } },
      },
    });
    if (!medicine) throw new NotFoundException('Medicine not found');
    return this.decorateMedicine(medicine);
  }

  async createMedicine(user: AuthUser, dto: any) {
    const hospitalId = resolveHospitalId(user, dto.hospitalId);
    const medicine = await this.prisma.medicine.create({
      data: {
        hospitalId,
        sku: dto.sku || generateCode('MED', 6),
        name: dto.name,
        genericName: dto.genericName,
        category: dto.category,
        form: dto.form,
        strength: dto.strength,
        manufacturer: dto.manufacturer,
        unit: dto.unit ?? 'tablet',
        reorderLevel: dto.reorderLevel ?? 20,
        unitCost: dto.unitCost ?? 0,
        mrp: dto.mrp ?? 0,
        taxPercent: dto.taxPercent ?? 0,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'CREATE',
      entity: 'Medicine',
      entityId: medicine.id,
      description: `Medicine ${medicine.name} added to catalogue`,
    });
    return medicine;
  }

  async updateMedicine(user: AuthUser, id: string, dto: any) {
    const existing = await this.prisma.medicine.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Medicine not found');
    const updated = await this.prisma.medicine.update({
      where: { id },
      data: {
        name: dto.name,
        genericName: dto.genericName,
        category: dto.category,
        form: dto.form,
        strength: dto.strength,
        manufacturer: dto.manufacturer,
        unit: dto.unit,
        reorderLevel: dto.reorderLevel,
        unitCost: dto.unitCost,
        mrp: dto.mrp,
        taxPercent: dto.taxPercent,
        isActive: dto.isActive,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'UPDATE',
      entity: 'Medicine',
      entityId: id,
      description: `Medicine ${updated.name} updated`,
    });
    return updated;
  }

  async archiveMedicine(user: AuthUser, id: string) {
    const existing = await this.prisma.medicine.findFirst({
      where: { id, ...tenantScope(user), deletedAt: null },
      include: { batches: true },
    });
    if (!existing) throw new NotFoundException('Medicine not found');
    await this.prisma.medicine.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: existing.hospitalId,
      action: 'DELETE',
      entity: 'Medicine',
      entityId: id,
      description: `Medicine ${existing.name} archived`,
    });
    return { success: true };
  }

  async listBatches(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.MedicineBatchWhereInput = {
      ...tenantScope(user, query.hospitalId),
      isActive: true,
    };
    if (query.medicineId) where.medicineId = query.medicineId;
    if (query.search) {
      where.OR = [
        { batchNumber: { contains: query.search, mode: 'insensitive' } },
        { medicine: { name: { contains: query.search, mode: 'insensitive' } } },
      ];
    }
    if (query.expiring === 'true') {
      const days = Number(query.days || 30);
      where.expiryDate = { lte: new Date(Date.now() + days * 86_400_000) };
      where.quantity = { gt: 0 };
    }
    if (query.expired === 'true') {
      where.expiryDate = { lte: new Date() };
      where.quantity = { gt: 0 };
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.medicineBatch.findMany({
        where,
        include: {
          medicine: { select: { id: true, name: true, unit: true, reorderLevel: true } },
        },
        orderBy: { expiryDate: 'asc' },
        skip,
        take,
      }),
      this.prisma.medicineBatch.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async addBatch(user: AuthUser, dto: any) {
    const medicine = await this.prisma.medicine.findFirst({
      where: { id: dto.medicineId, ...tenantScope(user), deletedAt: null },
    });
    if (!medicine) throw new BadRequestException('Medicine not found');
    const expiry = new Date(dto.expiryDate);
    if (expiry.getTime() <= Date.now()) throw new BadRequestException('Expired stock cannot be added');

    const duplicate = await this.prisma.medicineBatch.findFirst({
      where: { medicineId: medicine.id, batchNumber: dto.batchNumber },
    });
    if (duplicate) throw new ConflictException('This batch number already exists for the medicine');

    const batch = await this.prisma.$transaction(async (tx) => {
      const created = await tx.medicineBatch.create({
        data: {
          hospitalId: medicine.hospitalId,
          medicineId: medicine.id,
          batchNumber: dto.batchNumber,
          manufacturingDate: dto.manufacturingDate || null,
          expiryDate: expiry,
          quantity: dto.quantity,
          initialQuantity: dto.quantity,
          unitCost: dto.unitCost ?? medicine.unitCost,
          mrp: dto.mrp ?? medicine.mrp,
        },
      });
      const balance = await tx.medicineBatch.aggregate({
        where: { medicineId: medicine.id },
        _sum: { quantity: true },
      });
      await tx.inventoryTransaction.create({
        data: {
          hospitalId: medicine.hospitalId,
          medicineId: medicine.id,
          batchId: created.id,
          type: InventoryTxnType.PURCHASE,
          quantity: dto.quantity,
          balance: balance._sum.quantity ?? dto.quantity,
          reference: dto.batchNumber,
          performedById: user.id,
        },
      });
      return created;
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: medicine.hospitalId,
      action: 'CREATE',
      entity: 'MedicineBatch',
      entityId: batch.id,
      description: `Batch ${batch.batchNumber} of ${medicine.name} received (${batch.quantity} units)`,
    });
    return batch;
  }

  async adjustStock(user: AuthUser, dto: any) {
    const batch = await this.prisma.medicineBatch.findFirst({
      where: { id: dto.batchId, ...tenantScope(user) },
      include: { medicine: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    const nextQuantity = batch.quantity + dto.quantity;
    if (nextQuantity < 0) throw new BadRequestException('Adjustment would result in negative stock');

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.medicineBatch.update({
        where: { id: batch.id },
        data: { quantity: nextQuantity },
      });
      const balance = await tx.medicineBatch.aggregate({
        where: { medicineId: batch.medicineId },
        _sum: { quantity: true },
      });
      await tx.inventoryTransaction.create({
        data: {
          hospitalId: batch.hospitalId,
          medicineId: batch.medicineId,
          batchId: batch.id,
          type: InventoryTxnType.ADJUSTMENT,
          quantity: dto.quantity,
          balance: balance._sum.quantity ?? nextQuantity,
          notes: dto.reason,
          performedById: user.id,
        },
      });
      return { batch: await tx.medicineBatch.findUniqueOrThrow({ where: { id: batch.id } }) };
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: batch.hospitalId,
      action: 'UPDATE',
      entity: 'MedicineBatch',
      entityId: batch.id,
      description: `Stock adjusted by ${dto.quantity} (${dto.reason})`,
      metadata: { delta: dto.quantity, reason: dto.reason },
    });
    return result;
  }

  async dispense(user: AuthUser, dto: any) {
    const hospitalId = user.hospitalId;
    if (!hospitalId) throw new BadRequestException('No hospital context');

    const prescription = await this.prisma.prescription.findFirst({
      where: { id: dto.prescriptionId, hospitalId },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, patientCode: true, userId: true, email: true } },
        items: true,
      },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (!([PrescriptionStatus.ISSUED, PrescriptionStatus.PARTIALLY_DISPENSED] as PrescriptionStatus[]).includes(prescription.status)) {
      throw new BadRequestException(`Prescription is ${prescription.status.toLowerCase()} and cannot be dispensed`);
    }

    const requested = new Map<string, number>();
    if (dto.items?.length) {
      for (const line of dto.items) {
        const item = prescription.items.find((i) => i.id === line.prescriptionItemId);
        if (!item) throw new BadRequestException('Prescription item does not belong to this prescription');
        const remaining = item.quantity - item.dispensedQuantity;
        if (line.quantity > remaining) {
          throw new BadRequestException(`Cannot dispense more than the remaining ${remaining} for ${item.medicineName}`);
        }
        requested.set(item.id, line.quantity);
      }
    } else {
      for (const item of prescription.items) {
        const remaining = item.quantity - item.dispensedQuantity;
        if (remaining > 0) requested.set(item.id, remaining);
      }
    }
    if (requested.size === 0) throw new BadRequestException('Nothing left to dispense for this prescription');

    const now = new Date();
    const dispensedSummary: Array<{ itemId: string; medicineName: string; quantity: number; cost: number }> = [];

    const updatedPrescription = await this.prisma.$transaction(
      async (tx) => {
        for (const [itemId, quantity] of requested) {
          const item = prescription.items.find((i) => i.id === itemId)!;
          let medicineId = item.medicineId;
          if (!medicineId) {
            const match = await tx.medicine.findFirst({
              where: {
                hospitalId,
                deletedAt: null,
                isActive: true,
                OR: [
                  { name: { equals: item.medicineName, mode: 'insensitive' } },
                  { genericName: { equals: item.medicineName, mode: 'insensitive' } },
                ],
              },
              select: { id: true },
            });
            if (!match) {
              throw new ConflictException(`${item.medicineName} is not in the pharmacy catalogue`);
            }
            medicineId = match.id;
          }

          const batches = await tx.medicineBatch.findMany({
            where: { medicineId, quantity: { gt: 0 }, expiryDate: { gt: now }, isActive: true, hospitalId },
            orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }],
          });

          let remaining = quantity;
          let cost = 0;
          for (const batch of batches) {
            if (remaining <= 0) break;
            const take = Math.min(batch.quantity, remaining);
            const updated = await tx.medicineBatch.updateMany({
              where: { id: batch.id, quantity: { gte: take } },
              data: { quantity: { decrement: take } },
            });
            if (updated.count === 0) continue;
            remaining -= take;
            cost += take * toNumber(batch.mrp);
            const balance = await tx.medicineBatch.aggregate({
              where: { medicineId },
              _sum: { quantity: true },
            });
            await tx.inventoryTransaction.create({
              data: {
                hospitalId,
                medicineId,
                batchId: batch.id,
                type: InventoryTxnType.DISPENSE,
                quantity: -take,
                balance: balance._sum.quantity ?? 0,
                reference: prescription.prescriptionCode,
                notes: dto.notes,
                performedById: user.id,
              },
            });
          }
          if (remaining > 0) {
            throw new ConflictException(
              `Insufficient stock for ${item.medicineName}: short by ${remaining} unit(s)`,
            );
          }

          await tx.prescriptionItem.update({
            where: { id: item.id },
            data: {
              dispensedQuantity: { increment: quantity },
              ...(medicineId && !item.medicineId ? { medicineId } : {}),
            },
          });
          dispensedSummary.push({
            itemId: item.id,
            medicineName: item.medicineName,
            quantity,
            cost: Math.round(cost * 100) / 100,
          });
        }

        const refreshed = await tx.prescriptionItem.findMany({
          where: { prescriptionId: prescription.id },
        });
        const allDispensed = refreshed.every((i) => i.dispensedQuantity >= i.quantity);
        return tx.prescription.update({
          where: { id: prescription.id },
          data: {
            status: allDispensed ? PrescriptionStatus.DISPENSED : PrescriptionStatus.PARTIALLY_DISPENSED,
            ...(allDispensed ? { dispensedAt: new Date(), dispensedById: user.id } : {}),
          },
          include: { items: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    const totalCost = dispensedSummary.reduce((sum, item) => sum + item.cost, 0);
    if (prescription.patient.userId) {
      await this.notifications.create({
        userId: prescription.patient.userId,
        hospitalId,
        type: 'PRESCRIPTION_READY',
        severity: 'SUCCESS',
        title: 'Medicines dispensed',
        message: `Your prescription ${prescription.prescriptionCode} has been dispensed.`,
        link: `/medical-records?tab=prescriptions&prescription=${prescription.id}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId,
      action: 'DISPENSE',
      entity: 'Prescription',
      entityId: prescription.id,
      description: `Dispensed ${dispensedSummary.length} item(s) for ${prescription.prescriptionCode}`,
      metadata: { dispensed: dispensedSummary },
    });

    return {
      prescription: updatedPrescription,
      dispensed: dispensedSummary,
      totalCost,
      fullyDispensed: updatedPrescription.status === PrescriptionStatus.DISPENSED,
    };
  }

  async listTransactions(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where: Prisma.InventoryTransactionWhereInput = {
      ...tenantScope(user, query.hospitalId),
    };
    if (query.medicineId) where.medicineId = query.medicineId;
    if (query.type) where.type = query.type as InventoryTxnType;
    if (query.from || query.to) {
      const from = query.from ? new Date(query.from) : undefined;
      const to = query.to ? new Date(query.to) : undefined;
      if (to) to.setHours(23, 59, 59, 999);
      where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.inventoryTransaction.findMany({
        where,
        include: {
          medicine: { select: { id: true, name: true, unit: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.inventoryTransaction.count({ where }),
    ]);
    const userIds = [...new Set(rows.map((r) => r.performedById).filter(Boolean))] as string[];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
    return {
      data: rows.map((row) => ({
        ...row,
        performedBy: row.performedById ? userMap.get(row.performedById) ?? 'Staff' : 'System',
      })),
      meta: paginationMeta(total, page, pageSize),
    };
  }

  async alerts(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const days = 30;
    const [medicines, batches] = await this.prisma.$transaction([
      this.prisma.medicine.findMany({
        where: { ...scope, deletedAt: null, isActive: true },
        include: { batches: { where: { isActive: true } } },
      }),
      this.prisma.medicineBatch.findMany({
        where: {
          ...scope,
          isActive: true,
          quantity: { gt: 0 },
          expiryDate: { lte: new Date(Date.now() + days * 86_400_000) },
        },
        include: { medicine: { select: { id: true, name: true, unit: true } } },
        orderBy: { expiryDate: 'asc' },
        take: 100,
      }),
    ]);
    const now = new Date();
    const decorated = medicines.map((m) => this.decorateMedicine(m));
    return {
      lowStock: decorated
        .filter((m) => m.totalStock <= m.reorderLevel)
        .sort((a, b) => a.totalStock - b.totalStock),
      expiring: batches.filter((b) => b.expiryDate > now),
      expired: batches.filter((b) => b.expiryDate <= now),
      counts: {
        lowStock: decorated.filter((m) => m.totalStock <= m.reorderLevel).length,
        expiring: batches.filter((b) => b.expiryDate > now).length,
        expired: batches.filter((b) => b.expiryDate <= now).length,
      },
    };
  }

  async stats(user: AuthUser, hospitalId?: string) {
    const scope = tenantScope(user, hospitalId);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [medicines, batches, dispensedToday, prescriptionsPending] = await this.prisma.$transaction([
      this.prisma.medicine.findMany({
        where: { ...scope, deletedAt: null, isActive: true },
        include: { batches: { where: { isActive: true } } },
      }),
      this.prisma.medicineBatch.findMany({
        where: { ...scope, isActive: true },
        select: { quantity: true, unitCost: true, mrp: true, expiryDate: true },
      }),
      this.prisma.inventoryTransaction.count({
        where: { ...scope, type: 'DISPENSE', createdAt: { gte: start } },
      }),
      this.prisma.prescription.count({
        where: { ...scope, status: { in: ['ISSUED', 'PARTIALLY_DISPENSED'] } },
      }),
    ]);
    const now = new Date();
    const decorated = medicines.map((m) => this.decorateMedicine(m));
    return {
      totalMedicines: medicines.length,
      totalStockUnits: batches.filter((b) => b.expiryDate > now).reduce((sum, b) => sum + b.quantity, 0),
      inventoryValue: batches
        .filter((b) => b.expiryDate > now)
        .reduce((sum, b) => sum + b.quantity * toNumber(b.unitCost), 0),
      retailValue: batches
        .filter((b) => b.expiryDate > now)
        .reduce((sum, b) => sum + b.quantity * toNumber(b.mrp), 0),
      lowStockCount: decorated.filter((m) => m.totalStock <= m.reorderLevel).length,
      expiringCount: batches.filter(
        (b) => b.quantity > 0 && b.expiryDate > now && b.expiryDate <= new Date(now.getTime() + 30 * 86_400_000),
      ).length,
      expiredCount: batches.filter((b) => b.quantity > 0 && b.expiryDate <= now).length,
      dispensedToday,
      prescriptionsPending,
    };
  }

  /** Build invoice line items for a prescription (used by billing). */
  async billableItems(hospitalId: string, prescriptionId: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, hospitalId },
      include: { items: true },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    const medicineIds = prescription.items.map((i) => i.medicineId).filter(Boolean) as string[];
    const medicines = await this.prisma.medicine.findMany({ where: { id: { in: medicineIds } } });
    const medicineMap = new Map(medicines.map((m) => [m.id, m]));
    return {
      patientId: prescription.patientId,
      items: prescription.items.map((item) => {
        const medicine = item.medicineId ? medicineMap.get(item.medicineId) : undefined;
        const price = item.unitPrice ? toNumber(item.unitPrice) : medicine ? toNumber(medicine.mrp) : 0;
        const quantity = Math.max(item.dispensedQuantity, item.quantity);
        const taxPercent = medicine ? toNumber(medicine.taxPercent) : 0;
        return {
          category: 'PHARMACY' as const,
          description: `${item.medicineName} ${item.dosage} - ${quantity} ${medicine?.unit ?? 'unit'}`,
          quantity,
          unitPrice: price * (1 + taxPercent / 100),
          referenceId: prescription.id,
        };
      }),
    };
  }
}
