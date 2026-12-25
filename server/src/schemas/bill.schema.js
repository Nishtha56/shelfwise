import { z } from 'zod';

const paise = z.number().int().min(0).max(100_000_000_000);

export const createBillSchema = z.strictObject({
  requestId: z.uuid(),
  customerName: z.string().trim().max(60).optional(),
  items: z
    .array(
      z.strictObject({
        productId: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid product id'),
        quantity: z.number().int().positive().max(100000),
      })
    )
    .min(1, 'The cart is empty')
    .max(50, 'A bill can have at most 50 products')
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, 'A product appears twice'),
  cashPaise: paise,
  // The total the cashier saw. The server works out its own and refuses the sale if they differ.
  expectedTotalPaise: paise,
});

export const listBillsSchema = z.object({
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

export const salesSchema = z.object({
  days: z.coerce
    .number()
    .refine((n) => [7, 30, 90].includes(n), 'Choose 7, 30 or 90 days')
    .default(30),
  timezone: z.string().max(60).refine(isTimezone, 'Unknown time zone').default('UTC'),
});
