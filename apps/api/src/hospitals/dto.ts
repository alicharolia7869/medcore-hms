import { z } from 'zod';
import { passwordSchema } from '../auth/dto';

export const createHospitalSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(6).max(20),
  line1: z.string().trim().max(160).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(60).optional(),
  currency: z.string().trim().length(3).optional(),
  adminFirstName: z.string().trim().min(1).max(60),
  adminLastName: z.string().trim().min(1).max(60),
  adminEmail: z.string().trim().toLowerCase().email(),
  adminPassword: passwordSchema.optional(),
  plan: z.enum(['TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']).optional(),
});

export const updateHospitalSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  line1: z.string().trim().max(160).optional().nullable(),
  line2: z.string().trim().max(160).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  timezone: z.string().trim().max(60).optional(),
  currency: z.string().trim().length(3).optional(),
});

export const updateSubscriptionSchema = z.object({
  plan: z.enum(['TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']),
  status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'SUSPENDED']),
  priceMonthly: z.coerce.number().min(0).max(1_000_000),
  seats: z.coerce.number().int().min(1).max(10_000),
  endsAt: z.string().datetime({ offset: true }).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
