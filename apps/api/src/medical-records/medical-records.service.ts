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
import { AuthUser } from '../common/types';
import {
  dateRange,
  generateCode,
  normalizePagination,
  paginationMeta,
  tenantScope,
  toNumber,
} from '../common/utils';

function computeBmi(heightCm?: number | null, weightKg?: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

@Injectable()
export class MedicalRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private scopedWhere(user: AuthUser, query: Record<string, string | undefined>): Prisma.MedicalRecordWhereInput {
    const where: Prisma.MedicalRecordWhereInput = {
      ...tenantScope(user, query.hospitalId),
      isVoided: false,
    };
    if (user.role === Role.PATIENT) {
      if (!user.patientId) throw new ForbiddenException('No patient profile linked');
      where.patientId = user.patientId;
    } else if (query.patientId) {
      where.patientId = query.patientId;
    }
    if (query.doctorId) where.doctorId = query.doctorId;
    if (query.from || query.to) where.createdAt = dateRange(query.from, query.to);
    if (query.search) {
      where.OR = [
        { diagnosis: { contains: query.search, mode: 'insensitive' } },
        { chiefComplaint: { contains: query.search, mode: 'insensitive' } },
        { recordCode: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }
    return where;
  }

  async list(user: AuthUser, query: Record<string, string | undefined>) {
    const { page, pageSize, skip, take } = normalizePagination(query.page, query.pageSize);
    const where = this.scopedWhere(user, query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.medicalRecord.findMany({
        where,
        include: {
          patient: {
            select: { id: true, patientCode: true, firstName: true, lastName: true, dateOfBirth: true, gender: true },
          },
          doctor: { include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } } },
          appointment: { select: { id: true, scheduledAt: true, status: true } },
          _count: { select: { prescriptions: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.medicalRecord.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, page, pageSize) };
  }

  async get(user: AuthUser, id: string) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id, ...this.scopedWhere(user, {}) },
      include: {
        patient: true,
        doctor: { include: { user: { select: { firstName: true, lastName: true, email: true, phone: true } }, department: true } },
        appointment: true,
        prescriptions: { include: { items: true } },
      },
    });
    if (!record) throw new NotFoundException('Medical record not found');
    return record;
  }

  async create(user: AuthUser, dto: any) {
    if (!user.doctorId) throw new ForbiddenException('Only doctors can create medical records');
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
    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: user.hospitalId! },
      select: { code: true },
    });

    const bmi = computeBmi(
      dto.heightCm !== undefined && dto.heightCm !== null ? Number(dto.heightCm) : null,
      dto.weightKg !== undefined && dto.weightKg !== null ? Number(dto.weightKg) : null,
    );

    let record: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        record = await this.prisma.medicalRecord.create({
          data: {
            hospitalId: user.hospitalId!,
            patientId: patient.id,
            doctorId: user.doctorId,
            appointmentId: dto.appointmentId || null,
            recordCode: generateCode(`MR-${hospital.code}`, 6),
            chiefComplaint: dto.chiefComplaint,
            symptoms: dto.symptoms ?? [],
            bloodPressure: dto.bloodPressure,
            pulse: dto.pulse,
            temperature: dto.temperature,
            spo2: dto.spo2,
            heightCm: dto.heightCm,
            weightKg: dto.weightKg,
            bmi: bmi ?? undefined,
            diagnosis: dto.diagnosis,
            treatmentPlan: dto.treatmentPlan,
            allergies: dto.allergies,
            medicationHistory: dto.medicationHistory,
            vaccinationHistory: dto.vaccinationHistory,
            familyHistory: dto.familyHistory,
            notes: dto.notes,
            attachments: dto.attachments ?? [],
            followUpDate: dto.followUpDate || null,
            createdById: user.id,
          },
          include: {
            patient: { select: { id: true, firstName: true, lastName: true, userId: true } },
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    if (record.patient.userId) {
      await this.notifications.create({
        userId: record.patient.userId,
        hospitalId: record.hospitalId,
        type: 'SYSTEM',
        severity: 'INFO',
        title: 'New medical record',
        message: `A clinical note was added to your record by Dr. ${record.doctor.user.lastName}.`,
        link: `/medical-records?record=${record.id}`,
      });
    }
    await this.audit.log({
      userId: user.id,
      hospitalId: record.hospitalId,
      action: 'CREATE',
      entity: 'MedicalRecord',
      entityId: record.id,
      description: `Medical record created for ${record.patient.firstName} ${record.patient.lastName}`,
    });
    return record;
  }

  async update(user: AuthUser, id: string, dto: any) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!record) throw new NotFoundException('Medical record not found');
    if (record.isVoided) throw new BadRequestException('Voided records cannot be edited');
    if (user.role === Role.DOCTOR && record.doctorId !== user.doctorId) {
      throw new ForbiddenException('You can only edit your own clinical notes');
    }

    const height = dto.heightCm !== undefined ? toNumber(dto.heightCm) : toNumber(record.heightCm);
    const weight = dto.weightKg !== undefined ? toNumber(dto.weightKg) : toNumber(record.weightKg);
    const bmi = computeBmi(height || null, weight || null);

    const updated = await this.prisma.medicalRecord.update({
      where: { id },
      data: {
        chiefComplaint: dto.chiefComplaint,
        symptoms: dto.symptoms,
        bloodPressure: dto.bloodPressure,
        pulse: dto.pulse,
        temperature: dto.temperature,
        spo2: dto.spo2,
        heightCm: dto.heightCm,
        weightKg: dto.weightKg,
        bmi: bmi ?? undefined,
        diagnosis: dto.diagnosis,
        treatmentPlan: dto.treatmentPlan,
        allergies: dto.allergies,
        medicationHistory: dto.medicationHistory,
        vaccinationHistory: dto.vaccinationHistory,
        familyHistory: dto.familyHistory,
        notes: dto.notes,
        attachments: dto.attachments,
        followUpDate: dto.followUpDate === null ? null : dto.followUpDate,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: record.hospitalId,
      action: 'UPDATE',
      entity: 'MedicalRecord',
      entityId: id,
      description: 'Clinical record updated',
      metadata: { changed: Object.keys(dto) },
    });
    return updated;
  }

  async recordVitals(user: AuthUser, id: string, dto: any) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!record) throw new NotFoundException('Medical record not found');
    if (record.isVoided) throw new BadRequestException('Voided records cannot be updated');
    const height = dto.heightCm !== undefined ? toNumber(dto.heightCm) : toNumber(record.heightCm);
    const weight = dto.weightKg !== undefined ? toNumber(dto.weightKg) : toNumber(record.weightKg);
    const updated = await this.prisma.medicalRecord.update({
      where: { id },
      data: {
        bloodPressure: dto.bloodPressure,
        pulse: dto.pulse,
        temperature: dto.temperature,
        spo2: dto.spo2,
        heightCm: dto.heightCm,
        weightKg: dto.weightKg,
        bmi: computeBmi(height || null, weight || null) ?? undefined,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: record.hospitalId,
      action: 'UPDATE',
      entity: 'MedicalRecord',
      entityId: id,
      description: 'Patient vitals recorded',
    });
    return updated;
  }

  async void(user: AuthUser, id: string, reason: string) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id, ...tenantScope(user) },
    });
    if (!record) throw new NotFoundException('Medical record not found');
    if (user.role === Role.DOCTOR && record.doctorId !== user.doctorId) {
      throw new ForbiddenException('You can only void your own clinical notes');
    }
    if (record.isVoided) return { success: true };
    await this.prisma.medicalRecord.update({
      where: { id },
      data: { isVoided: true, voidedAt: new Date(), voidReason: reason },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: record.hospitalId,
      action: 'STATUS_CHANGE',
      entity: 'MedicalRecord',
      entityId: id,
      description: `Clinical record voided: ${reason}`,
      metadata: { reason },
    });
    return { success: true };
  }
}
