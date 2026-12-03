import { z } from 'zod';

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  email: z.string().trim().email().optional(),
  line1: z.string().trim().max(200).optional().nullable(),
  line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: z.string().trim().max(80).optional(),
  website: z.string().trim().max(200).optional().nullable(),
  timezone: z.string().trim().max(60).optional(),
  currency: z.string().trim().length(3).optional(),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  settings: z
    .object({
      appointmentSlotMinutes: z.coerce.number().int().min(5).max(120).optional(),
      lowStockThreshold: z.coerce.number().int().min(0).max(100000).optional(),
      expiryAlertDays: z.coerce.number().int().min(1).max(365).optional(),
      enableEmail: z.boolean().optional(),
      enableSms: z.boolean().optional(),
      paymentGateway: z.enum(['none', 'stripe', 'razorpay']).optional(),
      invoicePrefix: z.string().trim().min(1).max(10).optional(),
      workingHours: z
        .object({
          start: z.string().regex(/^\d{2}:\d{2}$/),
          end: z.string().regex(/^\d{2}:\d{2}$/),
        })
        .optional(),
    })
    .optional(),
});

export const gatewayKeysSchema = z.object({
  provider: z.enum(['stripe', 'razorpay']),
  secretKey: z.string().trim().min(8).max(200).optional(),
  keyId: z.string().trim().min(4).max(120).optional(),
  keySecret: z.string().trim().min(8).max(200).optional(),
  publishableKey: z.string().trim().max(200).optional(),
  webhookSecret: z.string().trim().max(200).optional(),
});

export const hospitalStatusSchema = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'SUSPENDED']),
});

export const subscriptionSchema = z.object({
  plan: z.enum(['TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']).optional(),
  status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'SUSPENDED']).optional(),
  priceMonthly: z.coerce.number().min(0).max(1_000_000).optional(),
  seats: z.coerce.number().int().min(1).max(100000).optional(),
  endsAt: z.coerce.date().optional().nullable(),
  autoRenew: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});
