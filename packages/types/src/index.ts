/**
 * MedCore HMS - shared domain contracts.
 * These are the canonical client/server enums. The API mirrors them in Prisma.
 */

export const ROLES = [
  'SUPER_ADMIN',
  'HOSPITAL_ADMIN',
  'DOCTOR',
  'NURSE',
  'RECEPTIONIST',
  'LAB_TECHNICIAN',
  'PHARMACIST',
  'ACCOUNTANT',
  'PATIENT',
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  HOSPITAL_ADMIN: 'Hospital Admin',
  DOCTOR: 'Doctor',
  NURSE: 'Nurse',
  RECEPTIONIST: 'Receptionist',
  LAB_TECHNICIAN: 'Lab Technician',
  PHARMACIST: 'Pharmacist',
  ACCOUNTANT: 'Accountant',
  PATIENT: 'Patient',
};

export const APPOINTMENT_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_TYPES = ['SCHEDULED', 'WALK_IN', 'EMERGENCY', 'FOLLOW_UP'] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const LAB_ORDER_STATUSES = [
  'ORDERED',
  'SAMPLE_COLLECTED',
  'PROCESSING',
  'RESULT_READY',
  'APPROVED',
  'CANCELLED',
] as const;
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export const PRESCRIPTION_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_DISPENSED',
  'DISPENSED',
  'CANCELLED',
] as const;
export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export const INVOICE_STATUSES = [
  'DRAFT',
  'PENDING',
  'PARTIALLY_PAID',
  'PAID',
  'CANCELLED',
  'REFUNDED',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_METHODS = [
  'CASH',
  'CARD',
  'UPI',
  'RAZORPAY',
  'STRIPE',
  'INSURANCE',
  'BANK_TRANSFER',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const INVOICE_CATEGORIES = [
  'CONSULTATION',
  'LABORATORY',
  'PHARMACY',
  'ROOM',
  'PROCEDURE',
  'OTHER',
] as const;
export type InvoiceCategory = (typeof INVOICE_CATEGORIES)[number];

export const BLOOD_GROUPS = [
  'A_POSITIVE',
  'A_NEGATIVE',
  'B_POSITIVE',
  'B_NEGATIVE',
  'AB_POSITIVE',
  'AB_NEGATIVE',
  'O_POSITIVE',
  'O_NEGATIVE',
  'UNKNOWN',
] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const LAB_PRIORITIES = ['ROUTINE', 'URGENT', 'STAT'] as const;
export type LabPriority = (typeof LAB_PRIORITIES)[number];

export const NOTIFICATION_TYPES = [
  'APPOINTMENT_CONFIRMED',
  'APPOINTMENT_REMINDER',
  'APPOINTMENT_CANCELLED',
  'LAB_RESULT_READY',
  'PRESCRIPTION_READY',
  'INVOICE_GENERATED',
  'PAYMENT_RECEIVED',
  'LOW_STOCK',
  'EXPIRY_ALERT',
  'EMERGENCY_APPOINTMENT',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const STATUS_TONES = {
  PENDING: 'warning',
  ORDERED: 'warning',
  DRAFT: 'neutral',
  CONFIRMED: 'info',
  SCHEDULED: 'info',
  IN_PROGRESS: 'info',
  PROCESSING: 'info',
  SAMPLE_COLLECTED: 'info',
  RESULT_READY: 'info',
  COMPLETED: 'success',
  APPROVED: 'success',
  PAID: 'success',
  SUCCESS: 'success',
  DISPENSED: 'success',
  VERIFIED: 'success',
  ACTIVE: 'success',
  ISSUED: 'success',
  RESOLVED: 'success',
  PARTIALLY_PAID: 'warning',
  PARTIALLY_DISPENSED: 'warning',
  CANCELLED: 'danger',
  NO_SHOW: 'danger',
  FAILED: 'danger',
  SUSPENDED: 'danger',
  EXPIRED: 'danger',
  INACTIVE: 'neutral',
  REFUNDED: 'neutral',
  TRIALING: 'info',
  PAST_DUE: 'warning',
} as const;

export type Paginated<T> = {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
};

export type Money = string | number;

export type SessionUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  hospitalId: string | null;
  hospital?: { id: string; name: string; slug: string; code: string; currency: string } | null;
  avatarUrl?: string | null;
  emailVerified: boolean;
  patientId?: string | null;
  doctorId?: string | null;
};

export type ApiError = {
  statusCode: number;
  message: string | string[];
  error?: string;
  code?: string;
};

/** Navigation permissions: which roles can see each module. */
export const MODULE_PERMISSIONS: Record<string, Role[]> = {
  all: ROLES.filter((r) => r !== 'PATIENT') as Role[],
  dashboard: [...ROLES],
  patients: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'ACCOUNTANT', 'LAB_TECHNICIAN', 'PHARMACIST'],
  doctors: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'PATIENT'],
  appointments: [...ROLES],
  departments: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'],
  'medical-records': ['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'PATIENT'],
  laboratory: ['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'LAB_TECHNICIAN', 'PATIENT'],
  pharmacy: ['HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST', 'NURSE'],
  billing: ['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT', 'PATIENT'],
  payments: ['HOSPITAL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'PATIENT'],
  reports: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT', 'DOCTOR'],
  hospitals: ['SUPER_ADMIN'],
  staff: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'],
  notifications: [...ROLES],
  settings: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT', 'PATIENT'],
  profile: [...ROLES],
};
