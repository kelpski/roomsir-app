import type { Context } from 'hono';
import type { z } from 'zod';
import { checkoutSchema, formatMoney, rentalDays } from '@roomsir/validation';
import { env } from '../env';
import { one, q, tx, type Db, pool } from '../db';
import { conflict, badRequest, notFound } from '../lib/http';
import { randomToken, sha256 } from '../lib/crypto';
import { stripe } from '../lib/stripe';
import { enqueue } from '../lib/jobs';
import { notify, notifyVendorTeam, emailTo, appLink } from '../lib/notify';
import { audit } from '../lib/audit';
import { findCart } from './cart';
import { areaInfo, reserveInventory, pricingOf, loadBookable } from './availability';
import { calculateRentalPrice } from './pricing';
import { validateDeliveryTarget } from './geo';
import { processRefund } from './refunds';
import { recordEvent } from './analytics';

type CheckoutInput = z.infer<typeof checkoutSchema>;

/** Cancel the caller's earlier unpaid checkouts so their holds don't block a new attempt. */
async function abandonPendingOrders(db: Db, cartId: string, exceptKey: string) {
  const rows = await q<any>(
    `SELECT id, stripe_checkout_session_id FROM orders WHERE payment_status='pending' AND idempotency_key <> $2 AND cart_id = $1 FOR UPDATE`,
    [cartId, exceptKey],
    db,
  );
  for (const o of rows) await expireOrder(db, o.id, 'Replaced by a newer checkout');
  return rows;
}

export async function expireOrder(db: Db, orderId: string, reason: string) {
  const o = await one<any>(`UPDATE orders SET payment_status='expired' WHERE id=$1 AND payment_status='pending' RETURNING id, stripe_checkout_session_id`, [orderId], db);
  if (!o) return false;
  await q(`UPDATE inventory_reservations SET status='released' WHERE order_id=$1 AND status='hold'`, [orderId], db);
  const fs = await q<any>(`UPDATE fulfillments SET status='cancelled', cancelled_at=now(), cancel_reason=$2 WHERE order_id=$1 AND status='pending_payment' RETURNING id`, [orderId, reason], db);
  for (const f of fs)
    await q(`INSERT INTO order_events(order_id, fulfillment_id, from_status, to_status, actor_type, note) VALUES ($1,$2,'pending_payment','cancelled','system',$3)`, [orderId, f.id, reason], db);
  if (o.stripe_checkout_session_id) {
    const s = stripe();
    if (s) await s.checkout.sessions.expire(o.stripe_checkout_session_id).catch(() => {});
  }
  return true;
}

/**
 * createCheckoutSession — validates the cart, reserves inventory (temporary
 * hold), snapshots pricing/commission into an order and starts payment.
 */
export async function createCheckoutSession(c: Context, input: CheckoutInput) {
  const user = c.get('user');
  const cart = await findCart(c, false);
  if (!cart) throw badRequest('empty_cart', 'Your cart is empty.');

  // Idempotency: the same submission returns the same order.
  const existing = await one<any>('SELECT * FROM orders WHERE idempotency_key=$1', [input.idempotencyKey]);
  if (existing) {
    const ownerOk = user ? existing.user_id === user.id : !existing.user_id;
    if (!ownerOk) throw conflict('idempotency_conflict', 'This checkout key was already used.');
    if (existing.payment_status === 'pending' && existing.stripe_checkout_session_id) {
      const s = stripe();
      const session = s ? await s.checkout.sessions.retrieve(existing.stripe_checkout_session_id) : null;
      if (session?.url) return { orderId: existing.id, orderNumber: existing.number, redirectUrl: session.url, guestAccessToken: null };
    }
    return { orderId: existing.id, orderNumber: existing.number, redirectUrl: null, guestAccessToken: null, status: existing.payment_status };
  }

  const target = await validateDeliveryTarget(input.delivery);
  if (!target.ok) throw badRequest('delivery_unsupported', target.message);
  const area = await areaInfo(input.delivery.serviceAreaId);

  const items = await q<any>('SELECT * FROM cart_items WHERE cart_id=$1 ORDER BY created_at', [cart.id]);
  if (!items.length) throw badRequest('empty_cart', 'Your cart is empty.');
  if (items.some((i) => i.service_area_id !== input.delivery.serviceAreaId))
    throw badRequest('area_mismatch', 'Some items in your cart are for a different city than the delivery address.');

  const guestToken = user ? null : randomToken(24);
  const guestHash = guestToken ? sha256(guestToken) : null;
  const expiresAt = new Date(Date.now() + env.CHECKOUT_HOLD_MINUTES * 60_000);

  const created = await tx(async (db) => {
    await abandonPendingOrders(db, cart.id, input.idempotencyKey);
    // Products locked in a stable order to avoid deadlocks.
    const sorted = [...items].sort((a, b) => (a.product_id < b.product_id ? -1 : 1));
    const reservations = new Map<string, string>();
    const products = new Map<string, any>();
    for (const it of sorted) {
      const { reservationId, check } = await reserveInventory(db, {
        productId: it.product_id,
        quantity: it.quantity,
        startDate: it.start_date,
        endDate: it.end_date,
        serviceAreaId: it.service_area_id,
        status: 'hold',
        expiresAt,
      });
      reservations.set(it.id, reservationId);
      products.set(it.id, check.ok ? check.product : null);
    }
    const lines = items.map((it) => ({ key: it.id, product: products.get(it.id), quantity: it.quantity, startDate: it.start_date, endDate: it.end_date }));
    const { quote, promo } = await calculateRentalPrice(lines, { promoCode: input.promoCode ?? cart.promo_code, userId: user?.id, taxRateBps: area.tax_rate_bps }, db);
    if (input.promoCode && promo && !promo.ok) throw badRequest('promo_invalid', promo.message ?? 'Invalid promo code');
    if (quote.total !== input.expectedTotal) {
      throw conflict('price_changed', `Prices changed while you were checking out. The new total is ${formatMoney(quote.total, quote.currency)}.`, { total: quote.total });
    }
    const startDate = items.reduce((m, i) => (i.start_date < m ? i.start_date : m), items[0].start_date);
    const endDate = items.reduce((m, i) => (i.end_date > m ? i.end_date : m), items[0].end_date);
    const order = await one<any>(
      `INSERT INTO orders(cart_id, user_id, customer_name, customer_email, customer_phone, currency, rental_subtotal, quantity_discounts, delivery_fees,
          promo_code, promo_discount, deposits, tax, tax_rate_bps, total, platform_revenue, service_area_id, hotel_id, accommodation_name,
          delivery_address, room_number, delivery_instructions, lat, lng, billing, notes, start_date, end_date, idempotency_key,
          guest_token_hash, payment_provider, consent, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)
       RETURNING *`,
      [
        cart.id, user?.id ?? null, input.customer.fullName, input.customer.email, input.customer.phone, quote.currency, quote.rentalSubtotal,
        quote.quantityDiscounts, quote.deliveryFees, quote.promoCode, quote.promoDiscount, quote.deposits, quote.tax, area.tax_rate_bps,
        quote.total, quote.platformRevenue, area.id, target.hotel?.id ?? null, input.delivery.accommodationName ?? target.hotel?.name ?? null,
        input.delivery.address, input.delivery.roomNumber ?? null, input.delivery.instructions ?? null, input.delivery.lat ?? null,
        input.delivery.lng ?? null, input.billing ? JSON.stringify(input.billing) : null, input.notes ?? null, startDate, endDate,
        input.idempotencyKey, guestHash, env.PAYMENTS_MODE,
        JSON.stringify({ terms: env.TERMS_VERSION, cancellationPolicy: env.TERMS_VERSION, at: new Date().toISOString(), ip: c.req.header('x-forwarded-for') ?? null }),
        expiresAt,
      ],
      db,
    );
    const fulfillmentIds = new Map<string, string>();
    for (const v of quote.vendors) {
      const vItems = items.filter((i) => products.get(i.id).vendor_id === v.vendorId);
      const vendor = await one<any>('SELECT auto_accept_orders FROM vendor_profiles WHERE id=$1', [v.vendorId], db);
      const requiresConfirmation = !vendor.auto_accept_orders && vItems.some((i) => products.get(i.id).requires_vendor_confirmation);
      const f = await one<any>(
        `INSERT INTO fulfillments(order_id, vendor_id, requires_confirmation, rental_net, delivery_fee, deposit, promo_share, commission_bps, commission, vendor_earnings, tax, start_date, end_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          order.id, v.vendorId, requiresConfirmation, v.rentalNet, v.deliveryFee, v.deposit, v.promoShare, v.commissionBps, v.commission,
          v.vendorEarnings, v.tax,
          vItems.reduce((m, i) => (i.start_date < m ? i.start_date : m), vItems[0].start_date),
          vItems.reduce((m, i) => (i.end_date > m ? i.end_date : m), vItems[0].end_date),
        ],
        db,
      );
      fulfillmentIds.set(v.vendorId, f.id);
      await q(
        `INSERT INTO commissions(fulfillment_id, vendor_id, base_amount, rate_bps, amount, adjusted_amount, currency) VALUES ($1,$2,$3,$4,$5,$5,$6)`,
        [f.id, v.vendorId, v.rentalNet, v.commissionBps, v.commission, quote.currency],
        db,
      );
      await q(`INSERT INTO order_events(order_id, fulfillment_id, to_status, actor_type, actor_user_id) VALUES ($1,$2,'pending_payment','customer',$3)`, [order.id, f.id, user?.id ?? null], db);
    }
    for (const it of items) {
      const p = products.get(it.id);
      const ql = quote.lines.find((l) => l.key === it.id)!;
      await q(
        `INSERT INTO order_items(order_id, fulfillment_id, product_id, product_name, product_image, quantity, start_date, end_date, days, plan,
           unit_price, rental_gross, quantity_discount, rental_net, deposit, pricing_snapshot, reservation_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          order.id, fulfillmentIds.get(p.vendor_id), p.id, p.name, p.image, it.quantity, it.start_date, it.end_date,
          rentalDays(it.start_date, it.end_date), ql.plan, ql.unitPrice, ql.rentalGross, ql.quantityDiscount, ql.rentalNet, ql.deposit,
          JSON.stringify(pricingOf(p)), reservations.get(it.id),
        ],
        db,
      );
      await q('UPDATE inventory_reservations SET order_id=$1 WHERE id=$2', [order.id, reservations.get(it.id)], db);
    }
    return { order, quote };
  });

  const { order, quote } = created;
  await recordEvent('checkout_started', { orderId: order.id, total: quote.total, items: items.length }, user?.id ?? null);
  const s = stripe();
  if (!s) {
    // Development payment simulator. Refused in production (see env.ts).
    return {
      orderId: order.id,
      orderNumber: order.number,
      redirectUrl: `${env.APP_URL}/checkout/test-payment/${order.id}${guestToken ? `?access=${guestToken}` : ''}`,
      guestAccessToken: guestToken,
    };
  }

  const lineItems = (await q<any>('SELECT * FROM order_items WHERE order_id=$1', [order.id])).map((i) => ({
    quantity: 1,
    price_data: {
      currency: order.currency.toLowerCase(),
      unit_amount: i.rental_net,
      product_data: { name: `${i.product_name} × ${i.quantity}`, description: `${i.start_date} → ${i.end_date} (${i.days} day${i.days > 1 ? 's' : ''})` },
    },
  }));
  if (order.delivery_fees > 0) lineItems.push({ quantity: 1, price_data: { currency: order.currency.toLowerCase(), unit_amount: order.delivery_fees, product_data: { name: 'Delivery & collection', description: '' } } });
  if (order.deposits > 0) lineItems.push({ quantity: 1, price_data: { currency: order.currency.toLowerCase(), unit_amount: order.deposits, product_data: { name: 'Refundable security deposit', description: 'Refunded after the items are returned in good condition' } } });
  let discounts: { coupon: string }[] | undefined;
  if (order.promo_discount > 0) {
    const coupon = await s.coupons.create({ amount_off: order.promo_discount, currency: order.currency.toLowerCase(), duration: 'once', max_redemptions: 1, name: `Promo ${order.promo_code}` }, { idempotencyKey: `coupon-${order.id}` });
    discounts = [{ coupon: coupon.id }];
  }
  const accessQs = guestToken ? `&access=${guestToken}` : '';
  const session = await s.checkout.sessions.create(
    {
      mode: 'payment',
      line_items: lineItems.map((l) => ({ ...l, price_data: { ...l.price_data, product_data: { name: l.price_data.product_data.name, ...(l.price_data.product_data.description ? { description: l.price_data.product_data.description } : {}) } } })),
      discounts,
      customer_email: order.customer_email,
      client_reference_id: order.id,
      metadata: { kind: 'order', order_id: order.id },
      payment_intent_data: { transfer_group: order.id, metadata: { kind: 'order', order_id: order.id } },
      success_url: `${env.APP_URL}/checkout/complete?session_id={CHECKOUT_SESSION_ID}&order=${order.id}${accessQs}`,
      cancel_url: `${env.APP_URL}/checkout?cancelled=${order.id}`,
      expires_at: Math.floor(Date.now() / 1000) + Math.max(30, env.CHECKOUT_HOLD_MINUTES) * 60,
    },
    { idempotencyKey: `checkout-${order.id}` },
  );
  await q('UPDATE orders SET stripe_checkout_session_id=$2 WHERE id=$1', [order.id, session.id]);
  return { orderId: order.id, orderNumber: order.number, redirectUrl: session.url, guestAccessToken: guestToken };
}

/**
 * Marks an order paid. Idempotent: safe to call from the webhook, the success
 * page verification and retries. Only call with a verified payment.
 */
export async function completeOrderPayment(orderId: string, payment: { provider: 'stripe' | 'dev'; ref: string; amount: number; paymentIntentId?: string | null; receiptUrl?: string | null; fee?: number | null }) {
  const result = await tx(async (db) => {
    const order = await one<any>('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [orderId], db);
    if (!order) throw notFound('Order');
    if (order.payment_status !== 'pending' && order.payment_status !== 'expired') return { order, newlyPaid: false, needsRefund: false };
    const pay = await one<any>(
      `INSERT INTO payments(order_id, kind, provider, provider_ref, amount, currency, status, processing_fee, receipt_url)
       VALUES ($1,'order',$2,$3,$4,$5,'succeeded',$6,$7) ON CONFLICT (provider, provider_ref) DO NOTHING RETURNING id`,
      [order.id, payment.provider, payment.ref, payment.amount, order.currency, payment.fee ?? null, payment.receiptUrl ?? null],
      db,
    );
    if (!pay) return { order, newlyPaid: false, needsRefund: false };

    let needsRefund = payment.amount !== order.total;
    if (order.payment_status === 'expired' && !needsRefund) {
      // Late payment after the hold expired: try to re-reserve every item.
      const items = await q<any>('SELECT * FROM order_items WHERE order_id=$1 ORDER BY product_id', [order.id], db);
      try {
        await db.query('SAVEPOINT rereserve');
        for (const it of items) {
          const { reservationId } = await reserveInventory(db, { productId: it.product_id, quantity: it.quantity, startDate: it.start_date, endDate: it.end_date, serviceAreaId: order.service_area_id, status: 'confirmed', expiresAt: null, orderId: order.id });
          await q('UPDATE order_items SET reservation_id=$2 WHERE id=$1', [it.id, reservationId], db);
        }
        await db.query('RELEASE SAVEPOINT rereserve');
      } catch {
        await db.query('ROLLBACK TO SAVEPOINT rereserve');
        needsRefund = true;
      }
    }
    await q(
      `UPDATE orders SET payment_status='paid', paid_at=now(), stripe_payment_intent_id=coalesce($2, stripe_payment_intent_id), expires_at=NULL WHERE id=$1`,
      [order.id, payment.paymentIntentId ?? null],
      db,
    );
    if (needsRefund) return { order, newlyPaid: true, needsRefund: true };

    await q(`UPDATE inventory_reservations SET status='confirmed', expires_at=NULL WHERE order_id=$1 AND status IN ('hold','released')`, [order.id], db);
    const fs = await q<any>('SELECT * FROM fulfillments WHERE order_id=$1', [order.id], db);
    for (const f of fs) {
      const next = f.requires_confirmation ? 'awaiting_vendor_confirmation' : 'confirmed';
      await q(`UPDATE fulfillments SET status=$2, confirmed_at = CASE WHEN $2='confirmed' THEN now() ELSE NULL END, cancelled_at=NULL, cancel_reason=NULL WHERE id=$1`, [f.id, next], db);
      await q(`INSERT INTO order_events(order_id, fulfillment_id, from_status, to_status, actor_type) VALUES ($1,$2,$3,'payment_confirmed','system'),($1,$2,'payment_confirmed',$4,'system')`, [order.id, f.id, f.status, next], db);
      await q(
        `INSERT INTO deliveries(fulfillment_id, kind, scheduled_date) VALUES ($1,'delivery',$2),($1,'collection',$3) ON CONFLICT DO NOTHING`,
        [f.id, f.start_date, f.end_date],
        db,
      );
    }
    if (order.promo_code) await q('UPDATE discount_codes SET redemptions_count = redemptions_count + 1 WHERE code=$1', [order.promo_code], db);
    await q(`UPDATE products p SET booking_count = booking_count + 1 FROM (SELECT DISTINCT product_id FROM order_items WHERE order_id=$1) x WHERE p.id=x.product_id`, [order.id], db);
    // Remove the purchased lines from the buyer's cart.
    const cartIds = [order.cart_id, order.user_id ? (await one<any>('SELECT id FROM carts WHERE user_id=$1', [order.user_id], db))?.id : null].filter(Boolean);
    await q(
      `DELETE FROM cart_items ci USING order_items oi
        WHERE oi.order_id=$1 AND ci.cart_id = ANY($2::uuid[]) AND ci.product_id=oi.product_id AND ci.start_date=oi.start_date AND ci.end_date=oi.end_date`,
      [order.id, cartIds],
      db,
    );
    await queueOrderPaidWorkflows(db, order.id);
    return { order, newlyPaid: true, needsRefund: false };
  });

  if (result.needsRefund) {
    await processRefund({ orderId, amount: payment.amount, depositPortion: 0, reason: 'Items no longer available or amount mismatch at payment time', idempotencyKey: `autorefund-${orderId}`, actor: 'system' });
    await q(`UPDATE fulfillments SET status='cancelled', cancelled_at=now(), cancel_reason='Unavailable at payment time' WHERE order_id=$1 AND status <> 'cancelled'`, [orderId]);
  }
  return result;
}

async function queueOrderPaidWorkflows(db: Db, orderId: string) {
  const order = await one<any>('SELECT o.*, a.name AS area_name FROM orders o JOIN service_areas a ON a.id=o.service_area_id WHERE o.id=$1', [orderId], db);
  const items = await q<any>('SELECT oi.*, f.vendor_id FROM order_items oi JOIN fulfillments f ON f.id=oi.fulfillment_id WHERE oi.order_id=$1', [orderId], db);
  const money = (n: number) => formatMoney(n, order.currency);
  const content = {
    subject: `Your Roomsir rental ${order.number} is booked`,
    heading: 'Thanks — your rental is booked',
    paragraphs: [
      `We received your payment of ${money(order.total)}. Each vendor will confirm their part of the order and deliver to ${order.accommodation_name ?? order.delivery_address}.`,
    ],
    rows: [
      ['Order', order.number] as [string, string],
      ...items.map((i) => [`${i.product_name} × ${i.quantity}`, `${i.start_date} → ${i.end_date}`] as [string, string]),
      ['Total paid', money(order.total)] as [string, string],
      ...(order.deposits ? [['Refundable deposit included', money(order.deposits)] as [string, string]] : []),
    ],
    cta: { label: 'View your rental', url: appLink(`/rentals/${order.id}`) },
  };
  if (order.user_id) {
    await notify({ db, userId: order.user_id, kind: 'order_confirmed', title: `Order ${order.number} confirmed`, body: 'Payment received. Vendors are preparing your rental.', link: `/rentals/${order.id}`, dedupeKey: `order_paid:${order.id}`, email: { category: 'orders', template: 'order_confirmation', content } });
  } else {
    await emailTo(order.customer_email, 'order_confirmation', content, `order_paid:${order.id}`, db);
  }
  const vendors = [...new Set(items.map((i) => i.vendor_id))];
  for (const v of vendors) {
    const vItems = items.filter((i) => i.vendor_id === v);
    await notifyVendorTeam(v, {
      db,
      kind: 'vendor_new_order',
      title: `New order ${order.number}`,
      body: `${vItems.length} item(s) for ${vItems[0].start_date} in ${order.area_name}.`,
      link: `/vendor/orders`,
      dedupeKey: `vendor_order:${order.id}:${v}`,
      email: {
        category: 'vendor',
        template: 'vendor_new_order',
        content: {
          subject: `New Roomsir order ${order.number}`,
          heading: 'You have a new order',
          paragraphs: ['Please review and confirm it in your Roomsir vendor workspace.'],
          rows: vItems.map((i) => [`${i.product_name} × ${i.quantity}`, `${i.start_date} → ${i.end_date}`] as [string, string]),
          cta: { label: 'Open orders', url: appLink('/vendor/orders') },
        },
      },
    });
  }
  await enqueue('discord', { channel: 'orders', content: `🧳 New paid order ${order.number} · ${money(order.total)} · ${items.length} item(s) · ${order.area_name}` }, { dedupeKey: `discord:order:${order.id}`, db });
  await recordEvent('booking_completed', { orderId: order.id, total: order.total, currency: order.currency }, order.user_id, db);
  if (order.user_id) {
    const prev = await one<any>(`SELECT count(*)::int n FROM orders WHERE user_id=$1 AND payment_status IN ('paid','partially_refunded','refunded') AND id <> $2`, [order.user_id, order.id], db);
    if (prev.n > 0) await recordEvent('repeat_booking', { orderId: order.id }, order.user_id, db);
  }
  await audit('order.paid', 'order', order.id, { total: order.total }, { db, role: 'system' });
}

/**
 * verifyAndCompleteCheckout — called when the customer lands on the success
 * page. Confirms with Stripe directly; never trusts the redirect alone.
 */
export async function verifyAndCompleteCheckout(sessionId: string) {
  const s = stripe();
  if (!s) throw badRequest('payments_not_configured', 'Stripe is not configured.');
  const session = await s.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge.balance_transaction'] });
  const orderId = session.metadata?.order_id;
  if (!orderId || session.metadata?.kind !== 'order') throw notFound('Order');
  if (session.payment_status === 'paid') await completeFromSession(session);
  return orderId;
}

export async function completeFromSession(session: any) {
  const pi = typeof session.payment_intent === 'string' ? await stripe()!.paymentIntents.retrieve(session.payment_intent, { expand: ['latest_charge.balance_transaction'] }) : session.payment_intent;
  const charge = pi?.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
  const fee = charge?.balance_transaction && typeof charge.balance_transaction === 'object' ? charge.balance_transaction.fee : null;
  return completeOrderPayment(session.metadata.order_id, {
    provider: 'stripe',
    ref: pi?.id ?? session.id,
    amount: session.amount_total,
    paymentIntentId: pi?.id ?? null,
    receiptUrl: charge?.receipt_url ?? null,
    fee,
  });
}

/** Simulated payment for PAYMENTS_MODE=dev only. */
export async function completeDevPayment(orderId: string) {
  if (env.PAYMENTS_MODE !== 'dev') throw badRequest('not_available', 'Test payments are disabled.');
  const order = await one<any>('SELECT total FROM orders WHERE id=$1', [orderId]);
  if (!order) throw notFound('Order');
  return completeOrderPayment(orderId, { provider: 'dev', ref: `dev_pi_${orderId}`, amount: order.total });
}

export { loadBookable };
