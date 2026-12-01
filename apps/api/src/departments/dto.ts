import { z } from 'zod';

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(1).max(12).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  location: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  isActive: z.boolean().optional(),
  hospitalId: z.string().trim().optional(),
});

export const roomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(20),
  ward: z.string().trim().min(1).max(60),
  type: z.enum(['GENERAL', 'PRIVATE', 'ICU', 'EMERGENCY', 'MATERNITY', 'ISOLATION']).default('GENERAL'),
  capacity: z.coerce.number().int().min(1).max(50).default(1),
  dailyRate: z.coerce.number().min(0).max(1_000_000).default(0),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'MAINTENANCE']).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
  hospitalId: z.string().trim().optional(),
});

export const roomOccupancySchema = z.object({
  occupiedBeds: z.coerce.number().int().min(0),
});
