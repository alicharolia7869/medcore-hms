import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrescriptionStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PdfService, formatDateLong } from '../pdf/pdf.service';
import { AuthUser } from '../common/types';
import {
  dateRange,
  generateCode,
  normalizePagination,
  paginationMeta,
  tenantScope,
} from '../common/utils';

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdf: PdfService,
  ) {}

  private scopedWhere(user: AuthUser, query: Record<string, string | undefined>): Prisma.PrescriptionWhereInput {
    const where: Prisma.PrescriptionWhereInput = { ...tenantScope(user, query.hospitalId) };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked');
      where.patientId = user.patientId;
    } else if (user.role === Role.DOCTOR && !query.all) {
      if (!user.doctorId) throw new ForbiddenException('No doctor profile linked');
      where.doctorId = user.doctorId;
    } else if (query.doctorId) {
      where.doctorId = query.doctorId;
    }
    if (user.role !== Role.PATIENT && query.patientId) where.patientId = query.patientId;
    if (query.status) where.status = query.status as PrescriptionStatus;
    if (query.from || query.to) where.issuedAt = dateRange(query.from, query.to);
    if (query.search) {
      where.OR = [
        { prescriptionCode: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: query.search, mode: 'insensitive' } } },
        { items: { some: { medicineName: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }
    return where;
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({
        where,
        include: {
          patient: {
            select: { id: true, patientCode: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true },
          },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          items: true,
        },
        orderBy: { issuedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.prescription.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, ...this.scopedWhere(user, {}) },
      include: {
        patient: { include: { address: true } },
        doctor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, phone: true } },
            department: true,
          },
        },
        hospital: true,
        items: true,
        medicalRecord: {
          select: { id: true, recordCode: true, diagnosis: true, chiefComplaint: true, createdAt: true },
        },
        appointment: { select: { id: true, scheduledAt: true, status: true } },
      },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    return prescription;
  }

  async create(user: AuthUser, dto: any) {
    if (!user.doctorId) throw new ForbiddenException('Only doctors can issue prescriptions');
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, hospitalId: user.hospitalId!, deletedAt: null },
    });
    if (!patient) throw new BadRequestException('Patient not found in this hospital');

    if (dto.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { id: dto.appointmentId, hospitalId: user.hospitalId!, patientId: patient.id },
      });
      if (!appointment) throw new BadRequestException('Appointment does not belong to this patient');
    }
    if (dto.medicalRecordId) {
      const record = await this.prisma.medicalRecord.findFirst({
        where: { id: dto.medicalRecordId, hospitalId: user.hospitalId!, patientId: patient.id },
      });
      if (!record) throw new BadRequestException('Medical record does not belong to this patient');
    }

    const medicineIds = dto.items.map((i: any) => i.medicineId).filter(Boolean) as string[];
    const medicines = medicineIds.length
      ? await this.prisma.medicine.findMany({
          where: { id: { in: medicineIds }, hospitalId: user.hospitalId! },
          select: { id: true, name: true, mrp: true },
        })
      : [];
    const medicineMap = new Map(medicines.map((m) => [m.id, m]));

    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: user.hospitalId! },
      select: { code: true, name: true },
    });
    const doctor = await this.prisma.doctor.findUniqueOrThrow({
      where: { id: user.doctorId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });

    const status = dto.saveAsDraft ? PrescriptionStatus.DRAFT : PrescriptionStatus.ISSUED;
    let prescription: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        prescription = await this.prisma.prescription.create({
          data: {
            hospitalId: user.hospitalId!,
            patientId: patient.id,
            doctorId: user.doctorId,
            appointmentId: dto.appointmentId || null,
            medicalRecordId: dto.medicalRecordId || null,
            prescriptionCode: generateCode(`RX-${hospital.code}`, 6),
            status,
            notes: dto.notes,
            instructions: dto.instructions,
            signatureName: `Dr. ${doctor.user.firstName} ${doctor.user.lastName}`,
            createdById: user.id,
            items: {
              create: dto.items.map((item: any) => ({
                medicineId: item.medicineId && medicineMap.has(item.medicineId) ? item.medicineId : null,
                medicineName: item.medicineName || medicineMap.get(item.medicineId)?.name || 'Medicine',
                dosage: item.dosage,
                frequency: item.frequency,
                durationDays: item.durationDays ?? 1,
                quantity: item.quantity ?? 1,
                instructions: item.instructions,
                unitPrice:
                  item.unitPrice ??
                  (item.medicineId && medicineMap.has(item.medicineId)
                    ? medicineMap.get(item.medicineId)!.mrp
                    : undefined),
              })),
            },
          },
          include: {
            patient: { select: { id: true, firstName: true, lastName: true, userId: true } },
            items: true,
          },
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    if (status === PrescriptionStatus.ISSUED) {
      if (prescription.patient.userId) {
        await this.notifications.create({
          userId: prescription.patient.userId,
          hospitalId: prescription.hospitalId,
          type: 'PRESCRIPTION_READY',
          severity: 'SUCCESS',
          title: 'New prescription',
          message: `Dr. ${doctor.user.lastName} issued a prescription for you (${prescription.items.length} medicine(s)).`,
          link: `/medical-records?tab=prescriptions&prescription=${prescription.id}`,
        });
      }
      await this.notifications.notifyRoles(prescription.hospitalId, [Role.PHARMACIST], {
        type: 'PRESCRIPTION_READY',
        severity: 'INFO',
        title: 'Prescription awaiting dispensing',
        message: `${prescription.patient.firstName} ${prescription.patient.lastName} - ${prescription.items.length} item(s).`,
        link: `/pharmacy?tab=prescriptions&prescription=${prescription.id}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: prescription.hospitalId,
      action: 'CREATE',
      entity: 'Prescription',
      entityId: prescription.id,
      description: `Prescription ${prescription.prescriptionCode} ${status === 'DRAFT' ? 'saved as draft' : 'issued'}`,
    });
    return prescription;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (user.role === Role.DOCTOR && prescription.doctorId !== user.doctorId) {
      throw new ForbiddenException('You can only edit your own prescriptions');
    }
    if (([PrescriptionStatus.DISPENSED, PrescriptionStatus.CANCELLED] as PrescriptionStatus[]).includes(prescription.status)) {
      throw new BadRequestException('Dispensed or cancelled prescriptions cannot be edited');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.prescriptionItem.deleteMany({ where: { prescriptionId: id } });
        await tx.prescriptionItem.createMany({
          data: dto.items.map((item: any) => ({
            prescriptionId: id,
            medicineId: item.medicineId || null,
            medicineName: item.medicineName,
            dosage: item.dosage,
            frequency: item.frequency,
            durationDays: item.durationDays ?? 1,
            quantity: item.quantity ?? 1,
            instructions: item.instructions,
            unitPrice: item.unitPrice,
          })),
        });
      }
      return tx.prescription.update({
        where: { id },
        data: { notes: dto.notes, instructions: dto.instructions },
        include: { items: true },
      });
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: prescription.hospitalId,
      action: 'UPDATE',
      entity: 'Prescription',
      entityId: id,
      description: 'Prescription updated',
      metadata: { changed: Object.keys(dto) },
    });
    return updated;
  }

  async issue(user: AuthUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, ...tenantScope(user) },
      include: { patient: { select: { userId: true, firstName: true, lastName: true } } },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.status !== PrescriptionStatus.DRAFT) {
      throw new BadRequestException('Only draft prescriptions can be issued');
    }
    const updated = await this.prisma.prescription.update({
      where: { id },
      data: { status: PrescriptionStatus.ISSUED, issuedAt: new Date() },
      include: { items: true },
    });
    if (prescription.patient.userId) {
      await this.notifications.create({
        userId: prescription.patient.userId,
        hospitalId: prescription.hospitalId,
        type: 'PRESCRIPTION_READY',
        severity: 'SUCCESS',
        title: 'Prescription issued',
        message: 'Your prescription is ready. Collect your medicines from the pharmacy.',
        link: `/medical-records?tab=prescriptions&prescription=${id}`,
      });
    }
    await this.notifications.notifyRoles(prescription.hospitalId, [Role.PHARMACIST], {
      type: 'PRESCRIPTION_READY',
      severity: 'INFO',
      title: 'Prescription awaiting dispensing',
      message: `${prescription.patient.firstName} ${prescription.patient.lastName} prescription issued.`,
      link: `/pharmacy?tab=prescriptions&prescription=${id}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: prescription.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'Prescription',
      entityId: id,
      description: 'Draft prescription issued',
    });
    return updated;
  }

  async cancel(user: AuthUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.status === PrescriptionStatus.DISPENSED) {
      throw new BadRequestException('A dispensed prescription cannot be cancelled');
    }
    const updated = await this.prisma.prescription.update({
      where: { id },
      data: { status: PrescriptionStatus.CANCELLED },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: prescription.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'Prescription',
      entityId: id,
      description: 'Prescription cancelled',
    });
    return updated;
  }

  async prescriptionPdf(user: AuthUser, id: string): Promise<{ bytes: Uint8Array; code: string }> {
    const prescription = await this.get(user, id);
    const bytes = await this.pdf.renderCached(`rx:${id}`, {
      title: 'Prescription',
      subtitle: prescription.prescriptionCode,
      hospital: {
        name: prescription.hospital.name,
        line1: prescription.hospital.line1,
        city: prescription.hospital.city,
        state: prescription.hospital.state,
        phone: prescription.hospital.phone,
        email: prescription.hospital.email,
        code: prescription.hospital.code,
      },
      meta: [
        ['Prescription No', prescription.prescriptionCode],
        ['Date', formatDateLong(prescription.issuedAt)],
        ['Patient', `${prescription.patient.firstName} ${prescription.patient.lastName}`],
        ['Patient ID', prescription.patient.patientCode],
        [
          'Age / Gender',
          `${new Date().getFullYear() - new Date(prescription.patient.dateOfBirth).getFullYear()} yrs / ${prescription.patient.gender}`,
        ],
        ['Phone', prescription.patient.phone],
        ['Prescribed by', `Dr. ${prescription.doctor.user.firstName} ${prescription.doctor.user.lastName}`],
        ['Department', prescription.doctor.department?.name ?? '-'],
        ['Diagnosis', prescription.medicalRecord?.diagnosis ?? '-'],
        ['Status', prescription.status],
      ],
      sections: [
        {
          heading: 'Medicines',
          table: {
            headers: ['Medicine', 'Dosage', 'Frequency', 'Duration', 'Qty', 'Instructions'],
            rows: prescription.items.map((item) => [
              item.medicineName,
              item.dosage,
              item.frequency,
              `${item.durationDays} day(s)`,
              String(item.quantity),
              item.instructions || '-',
            ]),
            widths: [24, 13, 16, 12, 7, 28],
          },
        },
        ...(prescription.instructions
          ? [{ heading: 'Instructions', lines: [prescription.instructions] }]
          : []),
        ...(prescription.notes ? [{ heading: 'Notes', lines: [prescription.notes] }] : []),
        {
          heading: 'Doctor',
          lines: [
            `Dr. ${prescription.doctor.user.firstName} ${prescription.doctor.user.lastName} — ${prescription.doctor.specialization}`,
            prescription.doctor.qualifications || '',
            prescription.doctor.licenseNumber ? `License: ${prescription.doctor.licenseNumber}` : '',
          ].filter(Boolean),
        },
      ],
      footerNote: `Prescription ${prescription.prescriptionCode} | ${prescription.hospital.name}`,
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: prescription.hospitalId,
      action: 'EXPORT',
      entity: 'Prescription',
      entityId: id,
      description: 'Prescription PDF downloaded',
    });
    return { bytes, code: prescription.prescriptionCode };
  }

  async pendingCount(user: AuthUser) {
    const scope = tenantScope(user);
    const count = await this.prisma.prescription.count({
      where: { ...scope, status: { in: ['ISSUED', 'PARTIALLY_DISPENSED'] } },
    });
    return { count };
  }
}
