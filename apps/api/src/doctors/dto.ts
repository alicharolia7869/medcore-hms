import { z } from 'zod';
import { passwordSchema } from '../auth/dto';

export const scheduleItemSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format'),
  slotMinutes: z.coerce.number().int().min(5).max(120).default(15),
  isActive: z.boolean().optional().default(true),
});

export const createDoctorSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional().nullable(),
  password: passwordSchema.optional(),
  departmentId: z.string().trim().min(1, 'Department is required'),
  specialization: z.string().trim().min(2).max(100),
  qualifications: z.string().trim().max(300).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(70).default(0),
  consultationFee: z.coerce.number().min(0).max(1_000_000).default(0),
  licenseNumber: z.string().trim().max(60).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  isAvailable: z.boolean().optional().default(true),
  schedule: z.array(scheduleItemSchema).optional(),
  hospitalId: z.string().trim().optional(),
});

export const updateDoctorSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  departmentId: z.string().trim().optional(),
  specialization: z.string().trim().min(2).max(100).optional(),
  qualifications: z.string().trim().max(300).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(70).optional(),
  consultationFee: z.coerce.number().min(0).max(1_000_000).optional(),
  licenseNumber: z.string().trim().max(60).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const schedulesSchema = z.object({
  schedules: z.array(scheduleItemSchema).max(21),
});
