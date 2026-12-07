/** Demo replacement for backend/src/env.ts: fixed settings for the in-browser API. */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const appUrl = location.origin + base;
const none = undefined as string | undefined;

export const env = {
  NODE_ENV: 'development' as 'development' | 'test' | 'production',
  PORT: 0,
  DATABASE_URL: 'pglite',
  APP_URL: appUrl,
  API_PUBLIC_URL: `${appUrl}/api`,
  COOKIE_SECURE: false,
  SESSION_DAYS: 30,
  PAYMENTS_MODE: 'dev' as 'stripe' | 'dev',
  STRIPE_SECRET_KEY: none,
  STRIPE_WEBHOOK_SECRET: none,
  CHECKOUT_HOLD_MINUTES: 30,
  PAYOUT_DELAY_DAYS: 2,
  DEFAULT_COMMISSION_BPS: 1500,
  RESEND_API_KEY: none,
  EMAIL_FROM: 'Roomsir <hello@roomsir.com>',
  GOOGLE_CLIENT_ID: none,
  GOOGLE_CLIENT_SECRET: none,
  GOOGLE_PLACES_API_KEY: none,
  DISCORD_ORDERS_WEBHOOK_URL: none,
  DISCORD_VENDORS_WEBHOOK_URL: none,
  UPLOAD_DIR: '/uploads',
  PRODUCT_MODERATION: false,
  REVIEW_MODERATION: false,
  RUN_WORKER: false,
  TERMS_VERSION: '2026-12-draft',
};
export type Env = typeof env;

export const integrations = {
  payments: env.PAYMENTS_MODE,
  email: 'outbox-log',
  googleAuth: false,
  appleAuth: false,
  googlePlaces: false,
  discord: false,
  push: false,
  demo: true,
};
