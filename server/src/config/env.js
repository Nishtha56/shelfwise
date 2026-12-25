import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z
    .string()
    .min(1)
    .refine((s) => !s.includes('USER:PASSWORD@CLUSTER'), 'paste your own MongoDB Atlas connection string'),
  JWT_SECRET: z
    .string()
    .min(32, 'must be at least 32 characters')
    // A copied example value is public, however long it is.
    .refine((s) => !s.startsWith('replace'), 'must be your own random value'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  console.error(`Check server/.env:\n${problems.join('\n')}`);
  process.exit(1);
}

export const env = result.data;
