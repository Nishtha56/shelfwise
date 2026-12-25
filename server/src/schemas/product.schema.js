import { z } from 'zod';
import { UNITS } from '../models/product.model.js';
import { categoryField } from './category.schema.js';

const paise = z.number().int().min(0).max(1_000_000_000);

// No defaults here: in an update, a default would overwrite the stored value.
const fields = {
  name: z.string().trim().min(1, 'Enter a name').max(100),
  sku: z.string().trim().toUpperCase().min(1, 'Enter a SKU').max(30),
  category: categoryField,
  unit: z.enum(UNITS),
  costPaise: paise,
  sellPaise: paise,
  discountPercent: z.number().int().min(0).max(100),
  reorderLevel: z.number().int().min(0).max(1_000_000),
  expiryDate: z.iso
    .date()
    .transform((s) => new Date(`${s}T00:00:00.000Z`))
    .nullable(),
};

export const createProductSchema = z.strictObject({
  ...fields,
  category: fields.category.default('other'),
  unit: fields.unit.default('pcs'),
  reorderLevel: fields.reorderLevel.default(5),
  discountPercent: fields.discountPercent.default(0),
  expiryDate: fields.expiryDate.default(null),
  openingStock: z.number().int().min(0).max(100000).default(0),
});

export const bulkProductsSchema = z.strictObject({ products: z.array(createProductSchema).min(1).max(500) });

export const updateProductSchema = z
  .strictObject(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(50).default(20);

export const listProductsSchema = z.object({
  search: z.string().trim().max(100).default(''),
  category: z.string().trim().max(30).optional(),
  status: z.enum(['all', 'low', 'expiring', 'expired', 'discounted']).default('all'),
  sort: z.enum(['name', 'quantity', 'expiry', 'newest']).default('name'),
  page,
  limit,
});

export const historySchema = z.object({ page, limit });
