import { beforeAll, describe, expect, it } from 'vitest';

process.env.PAYMENTS_MODE = 'stripe';
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_for_signature_tests';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';

let app: any, one: any, q: any, Stripe: any;

beforeAll(async () => {
  ({ app } = await import('./helpers'));
  ({ one, q } = await import('../src/db'));
  Stripe = (await import('stripe')).default;
  const { resetDb, fixtures } = await import('./helpers');
  await resetDb();
  const f = await fixtures();
  await q(`UPDATE vendor_profiles SET stripe_account_id='acct_test_1' WHERE id=$1`, [f.vendorA]);
});

function signed(payload: object) {
  const body = JSON.stringify(payload);
  const header = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_test_secret' });
  return { body, header };
}

describe('stripe webhook', () => {
  it('rejects invalid signatures', async () => {
    const res = await app.request('/api/webhooks/stripe', { method: 'POST', headers: { 'stripe-signature': 't=1,v1=bad' }, body: '{}' });
    expect(res.status).toBe(400);
  });

  it('processes a signed event once and ignores duplicates', async () => {
    const event = { id: 'evt_test_1', object: 'event', type: 'account.updated', data: { object: { id: 'acct_test_1', charges_enabled: true, payouts_enabled: true, details_submitted: true } } };
    const { body, header } = signed(event);
    const r1 = await app.request('/api/webhooks/stripe', { method: 'POST', headers: { 'stripe-signature': header }, body });
    expect(r1.status).toBe(200);
    const v = await one(`SELECT stripe_payouts_enabled FROM vendor_profiles WHERE stripe_account_id='acct_test_1'`);
    expect(v.stripe_payouts_enabled).toBe(true);
    const r2 = await app.request('/api/webhooks/stripe', { method: 'POST', headers: { 'stripe-signature': header }, body });
    expect(await r2.json()).toMatchObject({ duplicate: true });
  });
});
