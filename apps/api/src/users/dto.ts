import { z } from 'zod';
import { passwordSchema } from '../auth/dto';

export const STAFF_ROLES = [
  'HOSPITAL_ADMIN',
  'NURSE',
  'RECEPTIONIST',
  'LAB_TECHNICIAN',
  'PHARMACIST',
  'ACCOUNTANT',
] as const;

export const createStaffSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional().nullable(),
  role: z.enum(STAFF_ROLES),
  designation: z.string().trim().max(80).optional().nullable(),
  password: passwordSchema.optional(),
  sendWelcomeEmail: z.boolean().optional().default(true),
  hospitalId: z.string().trim().optional(),
});

export const updateStaffSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  designation: z.string().trim().max(80).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const resetStaffPasswordSchema = z.object({
  newPassword: passwordSchema.optional(),
});
