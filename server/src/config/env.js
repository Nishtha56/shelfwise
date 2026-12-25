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
  // Optional: without a user and password, the app runs but cannot email bills.
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().trim().default(''),
  SMTP_PASS: z.string().trim().default(''),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  console.error(`Check server/.env:\n${problems.join('\n')}`);
  process.exit(1);
}

export const env = result.data;
