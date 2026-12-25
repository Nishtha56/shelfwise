import { z } from 'zod';
import { emailField, passwordField } from './auth.schema.js';

// An empty value clears the field.
const optional = (schema) => z.union([z.literal('').transform(() => null), z.null(), schema]);

export const phoneField = z
  .string()
  .transform((s) => s.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{10,15}$/, 'Enter a phone number of 10 to 15 digits'));

export const updateProfileSchema = z.strictObject({
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
  shopName: z.string().trim().min(1, 'Enter your shop name').max(80),
  email: emailField,
  // No "@", so a username can never look like another person's email.
  username: optional(
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9._]{2,29}$/, 'Use 3 to 30 letters, numbers, dots or underscores')
  ),
  phone: optional(phoneField),
  gstNumber: optional(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GST number')
  ),
  currentPassword: z.string().max(200).optional(),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password').max(200),
  newPassword: passwordField,
});

const SIGNATURES = { jpeg: 'ffd8ff', png: '89504e47', webp: '52494646' };

// The browser shrinks pictures before upload. The first bytes must match the stated type.
export const pictureSchema = z.strictObject({
  picture: z
    .string()
    .max(250_000, 'That picture is too large')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Choose a JPG, PNG or WebP picture')
    .refine((s) => {
      const [, type, data] = s.match(/^data:image\/(\w+);base64,(.*)$/) ?? [];
      return type in SIGNATURES && Buffer.from(data.slice(0, 16), 'base64').toString('hex').startsWith(SIGNATURES[type]);
    }, 'That file is not a picture'),
});
