import { z } from 'zod';

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(200),
  category: z
    .enum(['CONSULTATION', 'LABORATORY', 'PHARMACY', 'ROOM', 'PROCEDURE', 'OTHER'])
    .default('OTHER'),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  unitPrice: z.coerce.number().min(0).max(10_000_000),
  referenceId: z.string().trim().optional().nullable(),
});

export const createInvoiceSchema = z.object({
  patientId: z.string().trim().min(1, 'Patient is required'),
  appointmentId: z.string().trim().optional().nullable(),
  items: z.array(invoiceItemSchema).min(1, 'Add at least one line item'),
  discountAmount: z.coerce.number().min(0).max(10_000_000).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  taxAmount: z.coerce.number().min(0).max(10_000_000).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  dueDate: z.coerce.date().optional().nullable(),
  status: z.enum(['DRAFT', 'PENDING']).default('PENDING'),
  hospitalId: z.string().trim().optional(),
});

export const updateInvoiceSchema = z.object({
  items: z.array(invoiceItemSchema).min(1).optional(),
  discountAmount: z.coerce.number().min(0).max(10_000_000).optional(),
  taxPercent: z.coerce.number().min(0).max(100).optional(),
  taxAmount: z.coerce.number().min(0).max(10_000_000).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  dueDate: z.coerce.date().optional().nullable(),
  status: z.enum(['DRAFT', 'PENDING']).optional(),
});

export const fromAppointmentSchema = z.object({
  appointmentId: z.string().trim().min(1),
  includeLab: z.boolean().default(true),
  includePharmacy: z.boolean().default(true),
  discountAmount: z.coerce.number().min(0).max(10_000_000).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const fromLabOrderSchema = z.object({
  labOrderId: z.string().trim().min(1),
  discountAmount: z.coerce.number().min(0).max(10_000_000).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
});

export const fromPrescriptionSchema = z.object({
  prescriptionId: z.string().trim().min(1),
  discountAmount: z.coerce.number().min(0).max(10_000_000).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
});

export const recordPaymentSchema = z.object({
  invoiceId: z.string().trim().min(1),
  amount: z.coerce.number().positive('Amount must be greater than zero').max(10_000_000),
  method: z.enum(['CASH', 'CARD', 'UPI', 'INSURANCE', 'BANK_TRANSFER']),
  transactionRef: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const gatewayOrderSchema = z.object({
  invoiceId: z.string().trim().min(1),
  amount: z.coerce.number().positive().max(10_000_000).optional(),
  provider: z.enum(['stripe', 'razorpay']),
});

export const verifyPaymentSchema = z.object({
  gatewayPaymentId: z.string().trim().optional().nullable(),
  signature: z.string().trim().optional().nullable(),
  orderId: z.string().trim().optional().nullable(),
});

export const refundSchema = z.object({
  amount: z.coerce.number().positive().max(10_000_000),
  reason: z.string().trim().min(3).max(300),
});
