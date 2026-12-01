import { z } from 'zod';

export const labTestSchema = z.object({
  code: z.string().trim().min(1).max(30).optional(),
  name: z.string().trim().min(2, 'Test name is required').max(120),
  category: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  sampleType: z.string().trim().max(40).default('Blood'),
  unit: z.string().trim().max(30).optional().nullable(),
  referenceRange: z.string().trim().max(120).optional().nullable(),
  price: z.coerce.number().min(0).max(1_000_000).default(0),
  turnaroundHours: z.coerce.number().int().min(1).max(720).default(24),
  isActive: z.boolean().optional(),
  hospitalId: z.string().trim().optional(),
});

export const updateLabTestSchema = labTestSchema.partial();

export const createLabOrderSchema = z.object({
  patientId: z.string().trim().min(1, 'Patient is required'),
  doctorId: z.string().trim().optional(),
  appointmentId: z.string().trim().optional().nullable(),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
  notes: z.string().trim().max(500).optional().nullable(),
  testIds: z.array(z.string().trim().min(1)).min(1, 'Select at least one test'),
  hospitalId: z.string().trim().optional(),
});

export const updateLabOrderSchema = z.object({
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  technicianId: z.string().trim().optional().nullable(),
});

export const labResultEntrySchema = z.object({
  results: z
    .array(
      z.object({
        id: z.string().trim().optional(),
        labTestId: z.string().trim().min(1),
        resultValue: z.string().trim().min(1, 'Result value is required').max(200),
        unit: z.string().trim().max(30).optional().nullable(),
        referenceRange: z.string().trim().max(120).optional().nullable(),
        isAbnormal: z.boolean().optional().default(false),
        remarks: z.string().trim().max(300).optional().nullable(),
      }),
    )
    .min(1),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const labStatusSchema = z.object({
  status: z.enum(['SAMPLE_COLLECTED', 'PROCESSING', 'RESULT_READY', 'APPROVED', 'CANCELLED']),
  notes: z.string().trim().max(500).optional().nullable(),
});
