import Stripe from 'stripe';
import { env } from '../env';

let client: Stripe | null = null;
/** Returns the Stripe client, or null when running in dev payments mode. */
export function stripe(): Stripe | null {
  if (env.PAYMENTS_MODE !== 'stripe' || !env.STRIPE_SECRET_KEY) return null;
  client ??= new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, appInfo: { name: 'Roomsir Marketplace' } });
  return client;
}
export function requireStripe(): Stripe {
  const s = stripe();
  if (!s) throw new Error('Stripe is not configured');
  return s;
}
