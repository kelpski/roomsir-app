import { Hono } from 'hono';
import { env } from '../env';
import { one, q, tx } from '../db';
import { stripe } from '../lib/stripe';
import { completeFromSession, expireOrder } from '../services/checkout';
import { completeExtension } from '../services/extensions';
import { syncConnectAccount } from '../services/connect';
import { audit } from '../lib/audit';

export const webhooks = new Hono();

/**
 * stripeWebhook — signature-verified; each event id is processed at most once
 * (stripe_events), and every handler is itself idempotent.
 */
webhooks.post('/stripe', async (c) => {
  const s = stripe();
  if (!s || !env.STRIPE_WEBHOOK_SECRET) return c.json({ error: 'not_configured' }, 400);
  const sig = c.req.header('stripe-signature');
  const raw = await c.req.text();
  let event;
  try {
    event = s.webhooks.constructEvent(raw, sig ?? '', env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return c.json({ error: 'invalid_signature' }, 400);
  }
  const fresh = await one(`INSERT INTO stripe_events(id, type) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING RETURNING id`, [event.id, event.type]);
  if (!fresh) {
    const done = await one<any>('SELECT processed_at FROM stripe_events WHERE id=$1', [event.id]);
    if (done?.processed_at) return c.json({ received: true, duplicate: true });
  }
  try {
    await handleStripeEvent(event);
    await q('UPDATE stripe_events SET processed_at=now() WHERE id=$1', [event.id]);
  } catch (e: any) {
    await audit('stripe.webhook_failed', 'stripe_event', event.id, { type: event.type, error: String(e?.message ?? e) }, { role: 'system' });
    return c.json({ error: 'processing_failed' }, 500); // Stripe will retry
  }
  return c.json({ received: true });
});

export async function handleStripeEvent(event: any) {
  const obj = event.data.object;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (obj.payment_status !== 'paid') return;
      if (obj.metadata?.kind === 'order') await completeFromSession(obj);
      if (obj.metadata?.kind === 'extension')
        await completeExtension(obj.metadata.extension_id, { provider: 'stripe', ref: typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.id, amount: obj.amount_total, paymentIntentId: obj.payment_intent });
      return;
    }
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed': {
      if (obj.metadata?.kind === 'order') await tx((db) => expireOrder(db, obj.metadata.order_id, 'Payment not completed'));
      return;
    }
    case 'charge.refunded': {
      // Refunds created outside Roomsir (e.g. Stripe dashboard) are reflected on the order.
      const pi = obj.payment_intent;
      const o = await one<any>('SELECT id, total FROM orders WHERE stripe_payment_intent_id=$1', [pi]);
      if (o && obj.amount_refunded > 0)
        await q(`UPDATE orders SET amount_refunded = GREATEST(amount_refunded, $2), payment_status = CASE WHEN GREATEST(amount_refunded,$2) >= total THEN 'refunded' ELSE 'partially_refunded' END WHERE id=$1`, [o.id, obj.amount_refunded]);
      return;
    }
    case 'account.updated':
      await syncConnectAccount(obj);
      return;
    case 'transfer.reversed':
      await q(`UPDATE payouts SET status='reversed' WHERE stripe_transfer_id=$1`, [obj.id]);
      return;
    default:
      return;
  }
}
