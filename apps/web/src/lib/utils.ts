export type AuthRole = 'SUPER_ADMIN' | 'HOSPITAL_ADMIN' | 'DOCTOR' | 'NURSE' | 'RECEPTIONIST' | 'LAB_TECHNICIAN' | 'PHARMACIST' | 'ACCOUNTANT' | 'PATIENT';

export interface AuthUser {
  id: string;
  email: string;
  role: AuthRole;
  hospitalId: string | null;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  emailVerified: boolean;
  patientId: string | null;
  doctorId: string | null;
  hospital: AuthHospital | null;
}

export interface AuthHospital {
  id: string;
  name: string;
  slug: string;
  code: string;
  currency: string;
  status: string;
}

export interface HospitalSettings {
  appointmentSlotMinutes: number;
  lowStockThreshold: number;
  expiryAlertDays: number;
  enableEmail: boolean;
  enableSms: boolean;
  paymentGateway: 'none' | 'stripe' | 'razorpay';
  invoicePrefix: string;
  workingHours: { start: string; end: string };
}

export interface Paginated<T> {
  data: T[];
  meta?: { page: number; pageSize: number; total: number; totalPages: number };
}

export function formatMoney(n: number | string): string {
  const value = Number(n) || 0;
  return `Rs. ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDateShort(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateLong(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZoneName: 'short' });
}

export function formatTime(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function toNumber(v: number | string | null | undefined): number {
  return Number(v ?? 0) || 0;
}

export function parseMoney(v: number | string | null | undefined): number {
  return toNumber(v);
}

export function calculateAge(dob: string | Date): number {
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return Math.max(0, age);
}

export function cn(...parts: Array<string | undefined | false | null>): string {
  return parts.filter(Boolean).join(' ');
}

export function toDisplay(name: string): string {
  return (name || '').trim().replace(/\s+/g, ' ');
}
