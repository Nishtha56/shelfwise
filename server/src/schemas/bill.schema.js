import { z } from 'zod';
import { emailField } from './auth.schema.js';
import { phoneField } from './profile.schema.js';

const paise = z.number().int().min(0).max(100_000_000_000);

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');

export const cartItems = z
  .array(z.strictObject({ productId: objectId, quantity: z.number().int().positive().max(100000) }))
  .min(1, 'The cart is empty')
  .max(50, 'A bill can have at most 50 products')
  .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, 'A product appears twice');

export const createBillSchema = z.strictObject({
  requestId: z.uuid(),
  customerName: z.string().trim().max(60).optional(),
  customerPhone: phoneField.optional(),
  customerEmail: emailField.optional(),
  items: cartItems,
  // The draft this cart was opened from. It is removed once the bill is saved.
  draftId: objectId.optional(),
  paymentMethod: z.enum(['cash', 'upi']).default('cash'),
  // Only used for cash.
  cashPaise: paise.default(0),
  // The total the cashier saw. The server works out its own and refuses the sale if they differ.
  expectedTotalPaise: paise,
});

const queryPaise = z.coerce.number().pipe(paise);

export const listBillsSchema = z.object({
  search: z.string().trim().max(100).default(''),
  // Exact times, because only the browser knows when the shop's day starts. `before` is not included.
  from: z.iso.datetime().optional(),
  before: z.iso.datetime().optional(),
  minPaise: queryPaise.optional(),
  maxPaise: queryPaise.optional(),
  paymentMethod: z.enum(['cash', 'upi']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// `since` is the start of the shop's day, which only the browser knows.
export const summarySchema = z.object({ since: z.iso.datetime().optional() });

const isTimezone = (name) => {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: name }));
  } catch {
    return false;
  }
};

const timezone = z.string().max(60).refine(isTimezone, 'Unknown time zone').default('UTC');

export const salesSchema = z.object({
  days: z.coerce
    .number()
    .refine((n) => [7, 30, 90].includes(n), 'Choose 7, 30 or 90 days')
    .default(30),
  timezone,
});

export const emailBillSchema = z.strictObject({
  email: z.string().trim().max(254).pipe(z.email('Enter a valid email')),
  timezone,
});
