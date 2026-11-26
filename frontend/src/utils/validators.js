import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const signupSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .regex(/[A-Za-z]/, 'Password must include at least one letter.')
      .regex(/[0-9]/, 'Password must include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match.",
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .regex(/[A-Za-z]/, 'Password must include at least one letter.')
      .regex(/[0-9]/, 'Password must include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match.",
    path: ['confirmPassword'],
  });

export const renameResumeSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'File name cannot be empty.')
    .max(120, 'File name cannot exceed 120 characters.')
    .regex(/^[\w\s.\-()]+$/, 'File name contains invalid characters.')
    .refine((val) => !/^\.+$/.test(val), 'File name cannot consist only of dots.'),
});

export const MAX_SINGLE_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_COMPARE_UPLOAD_BYTES = 4 * 1024 * 1024;

export const fileValidationSchema = z.object({
  size: z
    .number()
    .min(1, 'Uploaded file cannot be empty.')
    .max(MAX_SINGLE_UPLOAD_BYTES, 'File size must be 4MB or less.'),
  name: z.string().regex(/\.(pdf|docx)$/i, 'Only PDF and DOCX files are supported.'),
  type: z.string().optional(),
});

export const jobDescriptionSchema = z
  .string()
  .trim()
  .min(20, 'Job description must be at least 20 characters.')
  .max(10000, 'Job description cannot exceed 10,000 characters.');

/**
 * Extract field-level error messages from ZodError across Zod v3 (.errors) & v4 (.issues).
 */
export function extractZodFieldErrors(zodError) {
  const issues = zodError?.issues || zodError?.errors || [];
  const errors = {};
  for (const issue of issues) {
    const key = issue?.path?.[0];
    if (key && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

/**
 * Extract the first human-readable error message from a ZodError across Zod v3 & v4.
 */
export function extractZodMessage(zodError, fallback = 'Validation failed.') {
  const issues = zodError?.issues || zodError?.errors || [];
  return issues[0]?.message || zodError?.message || fallback;
}

/**
 * Extract auth error messages returned via query string or URL hash fragment.
 */
export function extractUrlAuthError(location) {
  const searchParams = new URLSearchParams(location?.search || '');
  const hashRaw = location?.hash || '';
  const hashStr = hashRaw.startsWith('#') ? hashRaw.slice(1) : hashRaw;
  const hashParams = new URLSearchParams(hashStr);
  return (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    ''
  );
}

/**
 * Evaluate password strength from 0 (empty) to 4 (strong).
 */
export function getPasswordStrength(password) {
  if (!password) {
    return { score: 0, label: '', color: 'bg-slate-200', textColor: 'text-slate-400' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;

  const levels = [
    { label: 'Very Weak', color: 'bg-red-500', textColor: 'text-red-600' },
    { label: 'Weak', color: 'bg-orange-500', textColor: 'text-orange-600' },
    { label: 'Fair', color: 'bg-amber-500', textColor: 'text-amber-600' },
    { label: 'Good', color: 'bg-blue-500', textColor: 'text-blue-600' },
    { label: 'Strong', color: 'bg-green-500', textColor: 'text-green-600' },
  ];
  return { score, ...levels[Math.min(score, 4)] };
}
