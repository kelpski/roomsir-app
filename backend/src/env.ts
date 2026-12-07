import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Load backend/.env when present (real environment variables take precedence).
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile) && process.env.NODE_ENV !== 'test') process.loadEnvFile(envFile);

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8787),
  DATABASE_URL: z.string().default('postgresql://roomsir:roomsir@localhost:5432/roomsir'),
  APP_URL: z.string().default('http://localhost:5173'),
  API_PUBLIC_URL: z.string().default('http://localhost:5173/api'),
  COOKIE_SECURE: bool,
  SESSION_DAYS: z.coerce.number().default(30),

  // Payments: "stripe" requires STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET.
  // "dev" simulates payment locally and is refused in production.
  PAYMENTS_MODE: z.enum(['stripe', 'dev']).default('dev'),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  CHECKOUT_HOLD_MINUTES: z.coerce.number().default(30),
  PAYOUT_DELAY_DAYS: z.coerce.number().default(2),
  DEFAULT_COMMISSION_BPS: z.coerce.number().default(1500),

  // Email: RESEND_API_KEY enables real delivery; otherwise emails are logged to email_outbox.
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Roomsir <hello@roomsir.com>'),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),

  DISCORD_ORDERS_WEBHOOK_URL: z.string().optional(),
  DISCORD_VENDORS_WEBHOOK_URL: z.string().optional(),

  UPLOAD_DIR: z.string().default(new URL('../uploads', import.meta.url).pathname),
  PRODUCT_MODERATION: bool,
  REVIEW_MODERATION: bool,
  RUN_WORKER: z
    .enum(['true', 'false', '1', '0', ''])
    .optional()
    .transform((v) => v !== 'false' && v !== '0'),
  TERMS_VERSION: z.string().default('2026-12-draft'),
});

export const env = schema.parse(process.env);
export type Env = typeof env;

if (env.NODE_ENV === 'production' && env.PAYMENTS_MODE === 'dev') {
  throw new Error('PAYMENTS_MODE=dev is not allowed in production. Configure Stripe.');
}
if (env.PAYMENTS_MODE === 'stripe' && (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET)) {
  throw new Error('PAYMENTS_MODE=stripe requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET');
}

export const integrations = {
  payments: env.PAYMENTS_MODE,
  email: env.RESEND_API_KEY ? 'resend' : 'outbox-log',
  googleAuth: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  appleAuth: false,
  googlePlaces: Boolean(env.GOOGLE_PLACES_API_KEY),
  discord: Boolean(env.DISCORD_ORDERS_WEBHOOK_URL || env.DISCORD_VENDORS_WEBHOOK_URL),
  push: false,
};
