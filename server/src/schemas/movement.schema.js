import { z } from 'zod';
import { REASONS } from '../models/movement.model.js';

export const createMovementSchema = z
  .object({
    productId: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid product id'),
    type: z.enum(['IN', 'OUT']),
    reason: z.string(),
    quantity: z.number().int().positive().max(100000),
    note: z.string().trim().max(200).optional(),
  })
  .refine((m) => REASONS[m.type].includes(m.reason), {
    path: ['reason'],
    message: 'Reason does not match the movement type',
  });
