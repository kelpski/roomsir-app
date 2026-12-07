/** Demo replacement for backend/src/lib/stripe.ts: payments are always simulated. */
export function stripe(): any {
  return null;
}
export function requireStripe(): any {
  throw new Error('Stripe is not available in the demo');
}
