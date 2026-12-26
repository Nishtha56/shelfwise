import { z } from 'zod';
import { cartItems, objectId } from './bill.schema.js';

// Customer details may be half typed. They are checked when the bill is saved.
export const saveDraftSchema = z.strictObject({
  draftId: objectId.optional(),
  customerName: z.string().trim().max(60).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  customerEmail: z.string().trim().max(254).optional(),
  items: cartItems,
});
