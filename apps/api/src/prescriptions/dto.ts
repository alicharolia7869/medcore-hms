import { z } from 'zod';

export const prescriptionItemSchema = z.object({
  medicineId: z.string().trim().optional().nullable(),
  medicineName: z.string().trim().min(1, 'Medicine name is required').max(120),
  dosage: z.string().trim().min(1, 'Dosage is required').max(80),
  frequency: z.string().trim().min(1, 'Frequency is required').max(80),
  durationDays: z.coerce.number().int().min(1).max(365).default(1),
  quantity: z.coerce.number().int().min(1).max(10000).default(1),
  instructions: z.string().trim().max(300).optional().nullable(),
  unitPrice: z.coerce.number().min(0).max(1_000_000).optional(),
});

export const createPrescriptionSchema = z.object({
  patientId: z.string().trim().min(1, 'Patient is required'),
  appointmentId: z.string().trim().optional().nullable(),
  medicalRecordId: z.string().trim().optional().nullable(),
  items: z.array(prescriptionItemSchema).min(1, 'Add at least one medicine').max(30),
  notes: z.string().trim().max(1000).optional().nullable(),
  instructions: z.string().trim().max(1000).optional().nullable(),
  saveAsDraft: z.boolean().optional().default(false),
});

export const updatePrescriptionSchema = z.object({
  items: z.array(prescriptionItemSchema).min(1).max(30).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  instructions: z.string().trim().max(1000).optional().nullable(),
});
