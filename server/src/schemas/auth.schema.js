import { z } from 'zod';

export const emailField = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));

// bcrypt reads only the first 72 bytes, so the limit is in bytes.
export const passwordField = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');

export const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(60),
  shopName: z.string().trim().min(1).max(80),
  email: emailField,
  password: passwordField,
});

export const loginSchema = z.strictObject({
  // An email or a username.
  identifier: z.string().trim().toLowerCase().min(1, 'Enter your email or username').max(254),
  password: z.string().min(1, 'Enter your password').max(200),
});
