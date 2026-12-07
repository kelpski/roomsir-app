import { formatMoney } from '@roomsir/validation';
import { one, q, tx } from '../db';
import { badRequest, notFound } from '../lib/http';
import { stripe } from '../lib/stripe';
import { notify, emailTo } from '../lib/notify';
import { audit } from '../lib/audit';

export interface RefundRequest {
  orderId: string;
  fulfillmentId?: string | null;
  amount: number;
  depositPortion: number;
  reason: string;
  idempotencyKey: string;
  actor: 'system' | 'vendor' | 'customer' | 'admin';
  actorUserId?: string | null;
}

/**
 * processRefund — records the refund first (idempotency key), then executes it
 * at the payment provider and settles order/fulfillment totals.
 */
export async function processRefund(r: RefundRequest) {
  if (r.amount <= 0) return null;
  const created = await tx(async (db) => {
    const prior = await one<any>('SELECT * FROM refunds WHERE idempotency_key=$1', [r.idempotencyKey], db);
    if (prior) return { refund: prior, fresh: false };
    const order = await one<any>('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [r.orderId], db);
    if (!order) throw notFound('Order');
    const paid = (await one<any>(`SELECT coalesce(sum(amount),0)::bigint s FROM payments WHERE order_id=$1 AND status IN ('succeeded','partially_refunded','refunded')`, [order.id], db)).s;
    const pending = (await one<any>(`SELECT coalesce(sum(amount),0)::bigint s FROM refunds WHERE order_id=$1 AND status IN ('pending','succeeded')`, [order.id], db)).s;
    const refundable = paid - pending;
    if (refundable <= 0) throw badRequest('nothing_to_refund', 'There is nothing left to refund on this order.');
    const amount = Math.min(r.amount, refundable);
    const payment = await one<any>(`SELECT * FROM payments WHERE order_id=$1 AND kind='order' ORDER BY created_at LIMIT 1`, [order.id], db);
    const refund = await one<any>(
      `INSERT INTO refunds(order_id, fulfillment_id, payment_id, amount, rental_portion, deposit_portion, reason, idempotency_key, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [order.id, r.fulfillmentId ?? null, payment?.id ?? null, amount, Math.max(0, amount - Math.min(r.depositPortion, amount)), Math.min(r.depositPortion, amount), r.reason, r.idempotencyKey, r.actorUserId ?? null],
      db,
    );
    return { refund, fresh: true, order, payment };
  });
  if (!created.fresh && created.refund.status !== 'pending') return created.refund;
  const refund = created.refund;
  const order = created.order ?? (await one<any>('SELECT * FROM orders WHERE id=$1', [refund.order_id]));

  let providerRef: string | null = null;
  try {
    const s = stripe();
    if (order.payment_provider === 'stripe') {
      if (!s || !order.stripe_payment_intent_id) throw new Error('Stripe payment not found for refund');
      const sr = await s.refunds.create({ payment_intent: order.stripe_payment_intent_id, amount: refund.amount, metadata: { order_id: order.id, refund_id: refund.id } }, { idempotencyKey: `refund-${refund.id}` });
      providerRef = sr.id;
    } else {
      providerRef = `dev_re_${refund.id}`;
    }
  } catch (e: any) {
    await q(`UPDATE refunds SET status='failed' WHERE id=$1`, [refund.id]);
    await audit('refund.failed', 'refund', refund.id, { error: String(e?.message ?? e) }, { role: 'system' });
    throw e;
  }

  await tx(async (db) => {
    const done = await one<any>(`UPDATE refunds SET status='succeeded', provider_ref=$2 WHERE id=$1 AND status='pending' RETURNING *`, [refund.id, providerRef], db);
    if (!done) return;
    const o = await one<any>(`UPDATE orders SET amount_refunded = amount_refunded + $2 WHERE id=$1 RETURNING *`, [order.id, refund.amount], db);
    const paid = (await one<any>(`SELECT coalesce(sum(amount),0)::bigint s FROM payments WHERE order_id=$1`, [order.id], db)).s;
    await q(`UPDATE orders SET payment_status = CASE WHEN amount_refunded >= $2 THEN 'refunded' ELSE 'partially_refunded' END WHERE id=$1`, [order.id, paid], db);
    if (refund.fulfillment_id) {
      const f = await one<any>(
        `UPDATE fulfillments SET refunded_amount = refunded_amount + $2, deposit_refunded = deposit_refunded + $3 WHERE id=$1 RETURNING *`,
        [refund.fulfillment_id, refund.rental_portion, refund.deposit_portion],
        db,
      );
      // Commission is reduced proportionally to refunded rental value.
      if (f && refund.rental_portion > 0) {
        await q(
          `UPDATE commissions SET adjusted_amount = GREATEST(0, amount - (($2::bigint * rate_bps + 5000) / 10000)) WHERE fulfillment_id=$1`,
          [f.id, Math.min(f.refunded_amount, f.rental_net)],
          db,
        );
      }
    }
    const msg = {
      subject: `Refund for order ${o.number}`,
      heading: 'Your refund is on its way',
      paragraphs: [`We refunded ${formatMoney(refund.amount, o.currency)} to your original payment method. Banks usually take 5–10 business days to show it.`, `Reason: ${refund.reason}`],
      cta: { label: 'View rental', url: `${process.env.APP_URL ?? ''}/rentals/${o.id}` },
    };
    if (o.user_id) await notify({ db, userId: o.user_id, kind: 'refund', title: `Refund of ${formatMoney(refund.amount, o.currency)} issued`, body: refund.reason, link: `/rentals/${o.id}`, dedupeKey: `refund:${refund.id}`, email: { category: 'orders', template: 'refund_confirmation', content: msg } });
    else await emailTo(o.customer_email, 'refund_confirmation', msg, `refund:${refund.id}`, db);
    await audit('refund.succeeded', 'refund', refund.id, { amount: refund.amount, orderId: o.id, actor: r.actor }, { db, actorId: r.actorUserId ?? null, role: r.actor });
  });
  return one<any>('SELECT * FROM refunds WHERE id=$1', [refund.id]);
}

/** Amount still refundable on a fulfillment, split into rental part and deposit part. */
export async function fulfillmentRefundable(fulfillmentId: string) {
  const f = await one<any>('SELECT * FROM fulfillments WHERE id=$1', [fulfillmentId]);
  if (!f) throw notFound('Fulfillment');
  const rental = Math.max(0, f.rental_net - f.promo_share + f.delivery_fee - f.refunded_amount);
  const deposit = Math.max(0, f.deposit - f.deposit_refunded);
  return { rental, deposit, fulfillment: f };
}
