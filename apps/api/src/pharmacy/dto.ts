import { z } from 'zod';

export const medicineSchema = z.object({
  sku: z.string().trim().max(40).optional(),
  name: z.string().trim().min(2, 'Medicine name is required').max(120),
  genericName: z.string().trim().max(120).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  form: z.string().trim().max(40).optional().nullable(),
  strength: z.string().trim().max(40).optional().nullable(),
  manufacturer: z.string().trim().max(120).optional().nullable(),
  unit: z.string().trim().max(20).optional().default('tablet'),
  reorderLevel: z.coerce.number().int().min(0).max(100000).default(20),
  unitCost: z.coerce.number().min(0).max(1_000_000).default(0),
  mrp: z.coerce.number().min(0).max(1_000_000).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  isActive: z.boolean().optional(),
  hospitalId: z.string().trim().optional(),
});

export const updateMedicineSchema = medicineSchema.partial();

export const batchSchema = z.object({
  medicineId: z.string().trim().min(1),
  batchNumber: z.string().trim().min(1).max(40),
  manufacturingDate: z.coerce.date().optional().nullable(),
  expiryDate: z.coerce.date(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  unitCost: z.coerce.number().min(0).max(1_000_000).optional(),
  mrp: z.coerce.number().min(0).max(1_000_000).optional(),
  hospitalId: z.string().trim().optional(),
});

export const adjustStockSchema = z.object({
  batchId: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(-1_000_000).max(1_000_000).refine((v) => v !== 0, 'Quantity cannot be zero'),
  reason: z.string().trim().min(3).max(300),
});

export const dispenseSchema = z.object({
  prescriptionId: z.string().trim().min(1),
  items: z
    .array(
      z.object({
        prescriptionItemId: z.string().trim().min(1),
        quantity: z.coerce.number().int().min(1).max(10000),
      }),
    )
    .optional(),
  notes: z.string().trim().max(300).optional(),
});
