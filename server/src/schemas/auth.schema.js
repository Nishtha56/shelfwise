import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));

export const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(60),
  shopName: z.string().trim().min(1).max(80),
  email,
  // bcrypt reads only the first 72 bytes, so the limit is in bytes.
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long'),
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
});
