import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    accountType: z.enum(['hospital', 'patient']).default('hospital'),
    firstName: z.string().trim().min(1, 'First name is required').max(60),
    lastName: z.string().trim().min(1, 'Last name is required').max(60),
    email,
    password: passwordSchema,
    phone: z.string().trim().min(6, 'Enter a valid phone number').max(20),
    hospitalName: z.string().trim().min(2).max(120).optional(),
    hospitalSlug: z.string().trim().min(1).max(120).optional(),
    dateOfBirth: z.string().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === 'hospital' && !data.hospitalName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hospitalName'],
        message: 'Hospital name is required',
      });
    }
    if (data.accountType === 'patient') {
      if (!data.hospitalSlug) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['hospitalSlug'],
          message: 'Select the hospital you are registered with',
        });
      }
      if (!data.dateOfBirth) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dateOfBirth'],
          message: 'Date of birth is required',
        });
      }
      if (!data.gender) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['gender'], message: 'Gender is required' });
      }
    }
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset token is invalid'),
  password: passwordSchema,
});

export const verifyEmailSchema = z.object({
  email,
  code: z.string().trim().length(6, 'Enter the 6-digit code'),
});

export const resendVerificationSchema = z.object({ email });

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(20).optional(),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type LoginDto = z.infer<typeof loginSchema>;
export type RegisterDto = z.infer<typeof registerSchema>;
export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
