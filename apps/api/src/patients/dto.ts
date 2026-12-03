import { z } from 'zod';
import { passwordSchema } from '../auth/dto';

export const addressSchema = z.object({
  line1: z.string().trim().min(2).max(160),
  line2: z.string().trim().max(160).optional().nullable(),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().max(80).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: z.string().trim().max(80).optional().default('India'),
});

const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().trim().toLowerCase().email().optional().nullable(),
);

export const createPatientSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  dateOfBirth: z.coerce.date(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  phone: z.string().trim().min(6, 'Enter a valid phone number').max(20),
  email: optionalEmail,
  bloodGroup: z
    .enum([
      'A_POSITIVE',
      'A_NEGATIVE',
      'B_POSITIVE',
      'B_NEGATIVE',
      'AB_POSITIVE',
      'AB_NEGATIVE',
      'O_POSITIVE',
      'O_NEGATIVE',
      'UNKNOWN',
    ])
    .optional()
    .default('UNKNOWN'),
  maritalStatus: z.string().trim().max(30).optional().nullable(),
  occupation: z.string().trim().max(80).optional().nullable(),
  emergencyContactName: z.string().trim().max(80).optional().nullable(),
  emergencyContactPhone: z.string().trim().max(20).optional().nullable(),
  emergencyContactRelation: z.string().trim().max(40).optional().nullable(),
  allergies: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  medicalHistory: z.string().trim().max(5000).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  address: addressSchema.optional(),
  createPortalAccount: z.boolean().optional().default(false),
  portalPassword: passwordSchema.optional(),
  hospitalId: z.string().trim().optional(),
});

export const updatePatientSchema = createPatientSchema
  .omit({ createPortalAccount: true, portalPassword: true, hospitalId: true })
  .partial()
  .extend({
    email: optionalEmail,
  });
