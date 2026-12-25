import { z } from 'zod';

// Stored in one form, so "Baby Care" and "baby-care" are the same category.
export const categoryField = z
  .string()
  .transform((s) => s.normalize('NFC').toLowerCase().replace(/[\s-]+/g, '-').replace(/^-|-$/g, ''))
  .pipe(
    z
      .string()
      .min(1, 'Enter a category name')
      .max(30, 'Use up to 30 characters')
      .regex(/^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N}&-]+$/u, 'Use only letters, numbers, spaces, "&" and "-"')
  );

export const createCategorySchema = z.strictObject({ name: categoryField });
