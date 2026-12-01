import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AuthUser, DEFAULT_HOSPITAL_SETTINGS, HospitalSettings } from './types';

/** Pagination defaults shared by every list endpoint. */
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

export function normalizePagination(page?: number | string, pageSize?: number | string) {
  const p = Math.max(1, Number(page) || 1);
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(pageSize) || DEFAULT_PAGE_SIZE));
  return { page: p, pageSize: size, skip: (p - 1) * size, take: size };
}

export function paginationMeta(total: number, page: number, pageSize: number) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * Resolves the hospital a request operates on.
 * Super admins may target any hospital explicitly; every other role is pinned
 * to their own hospital and cannot override it (tenant isolation).
 */
export function resolveHospitalId(user: AuthUser, requested?: string | null): string {
  if (user.role === Role.SUPER_ADMIN) {
    const id = requested || user.hospitalId;
    if (!id) throw new BadRequestException('hospitalId is required for this operation');
    return id;
  }
  if (!user.hospitalId) {
    throw new ForbiddenException('Your account is not linked to a hospital');
  }
  if (requested && requested !== user.hospitalId) {
    throw new ForbiddenException('Cross-hospital access is not permitted');
  }
  return user.hospitalId;
}

/**
 * Builds a Prisma `where` fragment scoped to the caller's hospital.
 * Super admin sees everything unless they explicitly pass a hospital filter.
 */
export function tenantScope(user: AuthUser, requested?: string | null) {
  if (user.role === Role.SUPER_ADMIN) {
    return requested ? { hospitalId: requested } : {};
  }
  if (!user.hospitalId) throw new ForbiddenException('Your account is not linked to a hospital');
  return { hospitalId: user.hospitalId };
}

/** Patients may only ever read their own clinical data. */
export function resolvePatientId(user: AuthUser, requested?: string | null): string {
  if (user.role === Role.PATIENT) {
    if (!user.patientId) throw new ForbiddenException('No patient profile linked to this account');
    if (requested && requested !== user.patientId) {
      throw new ForbiddenException('Patients can only access their own records');
    }
    return user.patientId;
  }
  if (!requested) throw new BadRequestException('patientId is required');
  return requested;
}

/** Restricts a patient-facing query to the caller's own profile. */
export function patientScope(user: AuthUser): { patientId?: string } {
  if (user.role === Role.PATIENT) {
    if (!user.patientId) throw new ForbiddenException('No patient profile linked to this account');
    return { patientId: user.patientId };
  }
  return {};
}

export function requireDoctorId(user: AuthUser): string {
  if (!user.doctorId) throw new ForbiddenException('Only doctors can perform this action');
  return user.doctorId;
}

export function assertSameHospital(user: AuthUser, hospitalId: string) {
  if (user.role === Role.SUPER_ADMIN) return;
  if (user.hospitalId !== hospitalId) throw new ForbiddenException('Cross-hospital access is not permitted');
}

export function notFound(entity: string): never {
  throw new NotFoundException(`${entity} not found`);
}

export function assertFound<T>(value: T | null | undefined, entity: string): T {
  if (!value) notFound(entity);
  return value;
}

export function settingsOf(raw: unknown): HospitalSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_HOSPITAL_SETTINGS };
  return {
    ...DEFAULT_HOSPITAL_SETTINGS,
    ...(raw as Partial<HospitalSettings>),
    workingHours: {
      ...DEFAULT_HOSPITAL_SETTINGS.workingHours,
      ...((raw as Partial<HospitalSettings>).workingHours ?? {}),
    },
  };
}

export function generateCode(prefix: string, length = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return `${prefix}-${out}`;
}

/** Strong temporary credential for staff accounts created by an administrator. */
export function temporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const bytes = randomBytes(10);
  let out = '';
  for (let i = 0; i < 9; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return `${out}${bytes[9] % 10}9`;
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

export function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === 'number' ? value : Number(value.toString());
  return Number.isFinite(n) ? n : 0;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function dateRange(from?: string, to?: string): { gte?: Date; lte?: Date } {
  const range: { gte?: Date; lte?: Date } = {};
  if (from) {
    const d = new Date(from);
    if (!Number.isNaN(d.getTime())) range.gte = startOfDay(d);
  }
  if (to) {
    const d = new Date(to);
    if (!Number.isNaN(d.getTime())) range.lte = endOfDay(d);
  }
  return range;
}

/** Calculate age in years from a date of birth. */
export function calculateAge(dob: Date | string): number {
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return Math.max(0, age);
}
