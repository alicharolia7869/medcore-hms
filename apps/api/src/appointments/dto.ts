import { z } from 'zod';

export const createAppointmentSchema = z.object({
  patientId: z.string().trim().min(1, 'Patient is required'),
  doctorId: z.string().trim().min(1, 'Doctor is required'),
  departmentId: z.string().trim().optional(),
  scheduledAt: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(5).max(240).default(30),
  type: z.enum(['SCHEDULED', 'WALK_IN', 'EMERGENCY', 'FOLLOW_UP']).default('SCHEDULED'),
  reason: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  fee: z.coerce.number().min(0).max(1_000_000).optional(),
  hospitalId: z.string().trim().optional(),
});

export const updateAppointmentSchema = z.object({
  patientId: z.string().trim().optional(),
  doctorId: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  scheduledAt: z.coerce.date().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(240).optional(),
  type: z.enum(['SCHEDULED', 'WALK_IN', 'EMERGENCY', 'FOLLOW_UP']).optional(),
  reason: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  fee: z.coerce.number().min(0).max(1_000_000).optional(),
});

export const appointmentStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
  note: z.string().trim().max(500).optional().nullable(),
});

export const checkInSchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
});
