import { Role } from '@prisma/client';

export interface AuthHospital {
  id: string;
  name: string;
  slug: string;
  code: string;
  currency: string;
  status: string;
}

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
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

export interface JwtPayload {
  sub: string;
  role: Role;
  hospitalId: string | null;
  tokenType: 'access' | 'refresh';
  iat?: number;
  exp?: number;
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

export const DEFAULT_HOSPITAL_SETTINGS: HospitalSettings = {
  appointmentSlotMinutes: 15,
  lowStockThreshold: 20,
  expiryAlertDays: 30,
  enableEmail: true,
  enableSms: false,
  paymentGateway: 'none',
  invoicePrefix: 'INV',
  workingHours: { start: '08:00', end: '20:00' },
};
