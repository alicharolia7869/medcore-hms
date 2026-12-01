import { z } from 'zod';

export const vitalsSchema = z.object({
  bloodPressure: z.string().trim().max(20).optional().nullable(),
  pulse: z.coerce.number().int().min(0).max(400).optional().nullable(),
  temperature: z.coerce.number().min(20).max(50).optional().nullable(),
  spo2: z.coerce.number().int().min(0).max(100).optional().nullable(),
  heightCm: z.coerce.number().min(0).max(300).optional().nullable(),
  weightKg: z.coerce.number().min(0).max(500).optional().nullable(),
});

export const createMedicalRecordSchema = vitalsSchema.extend({
  patientId: z.string().trim().min(1, 'Patient is required'),
  appointmentId: z.string().trim().optional().nullable(),
  chiefComplaint: z.string().trim().max(1000).optional().nullable(),
  symptoms: z.array(z.string().trim().min(1).max(120)).max(50).optional().default([]),
  diagnosis: z.string().trim().max(2000).optional().nullable(),
  treatmentPlan: z.string().trim().max(4000).optional().nullable(),
  allergies: z.string().trim().max(1000).optional().nullable(),
  medicationHistory: z.string().trim().max(3000).optional().nullable(),
  vaccinationHistory: z.string().trim().max(3000).optional().nullable(),
  familyHistory: z.string().trim().max(3000).optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
  attachments: z.array(z.string().trim().max(500)).max(20).optional().default([]),
  followUpDate: z.coerce.date().optional().nullable(),
});

export const updateMedicalRecordSchema = createMedicalRecordSchema
  .omit({ patientId: true })
  .partial();

export const voidRecordSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
