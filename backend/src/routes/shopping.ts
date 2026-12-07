import { Hono } from 'hono';
import { z } from 'zod';
import { addCartItemSchema, updateCartItemSchema, checkoutSchema, rentalDays } from '@roomsir/validation';
import { one, q } from '../db';
import { body, badRequest, conflict, notFound } from '../lib/http';
import { requireUser } from '../lib/auth';
import { rateLimit } from '../lib/ratelimit';
import { sha256 } from '../lib/crypto';
import { findCart, cartView } from '../services/cart';
import { validateRentalAvailability, previewQuote } from '../services/availability';
import { createCheckoutSession, verifyAndCompleteCheckout, completeDevPayment } from '../services/checkout';
import { completeExtension } from '../services/extensions';
import { recordEvent } from '../services/analytics';
import { cardDto, CARD_SELECT } from './catalog';
import { orderDto } from './rentals';
import { env } from '../env';

export const shopping = new Hono();

// ───────── cart ─────────
shopping.get('/cart', async (c) => c.json(await cartView(c)));

shopping.post('/cart/items', rateLimit('cart', 120, 60_000), async (c) => {
  const input = await body(c, addCartItemSchema);
  const cart = (await findCart(c, true))!;
  const existing = await one<any>(
    `SELECT quantity FROM cart_items WHERE cart_id=$1 AND product_id=$2 AND start_date=$3 AND end_date=$4 AND service_area_id=$5 AND hotel_id IS NOT DISTINCT FROM $6`,
    [cart.id, input.productId, input.startDate, input.endDate, input.serviceAreaId, input.hotelId ?? null],
  );
  const qty = (existing?.quantity ?? 0) + input.quantity;
  const check = await validateRentalAvailability({ productId: input.productId, quantity: qty, startDate: input.startDate, endDate: input.endDate, serviceAreaId: input.serviceAreaId });
  if (!check.ok) throw conflict(check.code, check.message, { available: check.available });
  const line = previewQuote(check.product, check.days, qty);
  await q(
    `INSERT INTO cart_items(cart_id, product_id, quantity, start_date, end_date, service_area_id, hotel_id, price_snapshot)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (cart_id, product_id, start_date, end_date, service_area_id, coalesce(hotel_id, '00000000-0000-0000-0000-000000000000'::uuid))
     DO UPDATE SET quantity = EXCLUDED.quantity, price_snapshot = EXCLUDED.price_snapshot`,
    [cart.id, input.productId, qty, input.startDate, input.endDate, input.serviceAreaId, input.hotelId ?? null, line.rentalNet],
  );
  await recordEvent('cart_added', { productId: input.productId, serviceAreaId: input.serviceAreaId }, c.get('user')?.id ?? null).catch(() => {});
  return c.json(await cartView(c), 201);
});

shopping.patch('/cart/items/:id', async (c) => {
  const input = await body(c, updateCartItemSchema);
  const cart = await findCart(c, false);
  const item = cart && (await one<any>('SELECT * FROM cart_items WHERE id=$1 AND cart_id=$2', [c.req.param('id'), cart.id]));
  if (!item) throw notFound('Cart item');
  const next = { quantity: input.quantity ?? item.quantity, startDate: input.startDate ?? item.start_date, endDate: input.endDate ?? item.end_date };
  const check = await validateRentalAvailability({ productId: item.product_id, ...next, serviceAreaId: item.service_area_id });
  if (!check.ok) throw conflict(check.code, check.message, { available: check.available });
  const line = previewQuote(check.product, check.days, next.quantity);
  try {
    await q('UPDATE cart_items SET quantity=$2, start_date=$3, end_date=$4, price_snapshot=$5 WHERE id=$1', [item.id, next.quantity, next.startDate, next.endDate, line.rentalNet]);
  } catch (e: any) {
    if (e?.code === '23505') throw conflict('duplicate_line', 'You already have this item for these dates in your cart.');
    throw e;
  }
  return c.json(await cartView(c));
});

/** Accept the current price for an item whose price changed. */
shopping.post('/cart/items/:id/accept-price', async (c) => {
  const cart = await findCart(c, false);
  const item = cart && (await one<any>('SELECT * FROM cart_items WHERE id=$1 AND cart_id=$2', [c.req.param('id'), cart.id]));
  if (!item) throw notFound('Cart item');
  const check = await validateRentalAvailability({ productId: item.product_id, quantity: item.quantity, startDate: item.start_date, endDate: item.end_date, serviceAreaId: item.service_area_id });
  if (!check.ok) throw conflict(check.code, check.message);
  await q('UPDATE cart_items SET price_snapshot=$2 WHERE id=$1', [item.id, previewQuote(check.product, check.days, item.quantity).rentalNet]);
  return c.json(await cartView(c));
});

shopping.delete('/cart/items/:id', async (c) => {
  const cart = await findCart(c, false);
  if (cart) await q('DELETE FROM cart_items WHERE id=$1 AND cart_id=$2', [c.req.param('id'), cart.id]);
  return c.json(await cartView(c));
});

shopping.put('/cart/promo', rateLimit('promo', 30, 60_000), async (c) => {
  const { code } = await body(c, z.object({ code: z.string().trim().max(40).nullable() }));
  const cart = (await findCart(c, true))!;
  await q('UPDATE carts SET promo_code=$2 WHERE id=$1', [cart.id, code || null]);
  const view = await cartView(c);
  if (code && view.promoMessage) {
    await q('UPDATE carts SET promo_code=NULL WHERE id=$1', [cart.id]);
    throw badRequest('promo_invalid', view.promoMessage);
  }
  return c.json(view);
});

// ───────── favorites ─────────
shopping.get('/favorites', async (c) => {
  const u = requireUser(c);
  const start = c.req.query('start');
  const end = c.req.query('end');
  const rows = await q<any>(
    `SELECT ${CARD_SELECT}, p.status, v.status AS vendor_status FROM favorites f JOIN products p ON p.id=f.product_id JOIN vendor_profiles v ON v.id=p.vendor_id
      WHERE f.user_id=$1 ORDER BY f.created_at DESC`,
    [u.id],
  );
  return c.json({ products: rows.map((r) => ({ ...cardDto(r), listed: r.status === 'active' && r.vendor_status === 'approved' })), start: start ?? null, end: end ?? null });
});
shopping.get('/favorites/ids', async (c) => {
  const u = c.get('user');
  if (!u) return c.json({ ids: [] });
  const rows = await q<any>('SELECT product_id FROM favorites WHERE user_id=$1', [u.id]);
  return c.json({ ids: rows.map((r) => r.product_id) });
});
shopping.put('/favorites/:productId', async (c) => {
  const u = requireUser(c);
  const ok = await one(`SELECT 1 FROM products WHERE id=$1`, [c.req.param('productId')]);
  if (!ok) throw notFound('Product');
  const ins = await one(`INSERT INTO favorites(user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING 1`, [u.id, c.req.param('productId')]);
  if (ins) await recordEvent('favorite_added', { productId: c.req.param('productId') }, u.id).catch(() => {});
  return c.json({ ok: true });
});
shopping.delete('/favorites/:productId', async (c) => {
  const u = requireUser(c);
  await q('DELETE FROM favorites WHERE user_id=$1 AND product_id=$2', [u.id, c.req.param('productId')]);
  return c.json({ ok: true });
});
/** Merge local (guest) favorites after sign-in. */
shopping.post('/favorites/merge', async (c) => {
  const u = requireUser(c);
  const { ids } = await body(c, z.object({ ids: z.array(z.string().uuid()).max(200) }));
  await q(`INSERT INTO favorites(user_id, product_id) SELECT $1, p.id FROM products p WHERE p.id = ANY($2::uuid[]) ON CONFLICT DO NOTHING`, [u.id, ids]);
  return c.json({ ok: true });
});

// ───────── checkout ─────────
shopping.post('/checkout/session', rateLimit('checkout', 20, 10 * 60_000), async (c) => {
  const input = await body(c, checkoutSchema);
  return c.json(await createCheckoutSession(c, input));
});

/** Success-page verification: asks Stripe, never trusts the redirect. */
shopping.post('/checkout/verify', rateLimit('verify-checkout', 60, 60_000), async (c) => {
  const { sessionId } = await body(c, z.object({ sessionId: z.string().min(5).max(300) }));
  const orderId = await verifyAndCompleteCheckout(sessionId);
  return c.json({ orderId });
});

/** Development payment simulator (PAYMENTS_MODE=dev only). */
shopping.post('/checkout/test-payment/:orderId', async (c) => {
  if (env.PAYMENTS_MODE !== 'dev') throw notFound();
  const o = await accessibleOrder(c, c.req.param('orderId'), c.req.query('access'));
  if (o.payment_status !== 'pending' && o.payment_status !== 'expired') return c.json({ orderId: o.id, status: o.payment_status });
  if (c.req.query('outcome') === 'fail') return c.json({ orderId: o.id, status: 'pending', failed: true });
  await completeDevPayment(o.id);
  return c.json({ orderId: o.id, status: 'paid' });
});
shopping.post('/checkout/test-payment/extension/:id', async (c) => {
  if (env.PAYMENTS_MODE !== 'dev') throw notFound();
  const u = requireUser(c);
  const ext = await one<any>(`SELECT e.*, o.user_id FROM rental_extensions e JOIN orders o ON o.id=e.order_id WHERE e.id=$1`, [c.req.param('id')]);
  if (!ext || ext.user_id !== u.id) throw notFound('Extension');
  if (ext.status !== 'awaiting_payment' && ext.status !== 'approved') throw conflict('not_payable', 'This extension is not awaiting payment.');
  const r = await completeExtension(ext.id, { provider: 'dev', ref: `dev_ext_${ext.id}`, amount: ext.additional_amount });
  return c.json({ orderId: ext.order_id, ok: r.ok });
});

/** Order lookup for the confirmation page (owner session or guest access token). */
shopping.get('/orders/:id', async (c) => {
  const o = await accessibleOrder(c, c.req.param('id'), c.req.query('access'));
  return c.json({ order: await orderDto(o.id, 'customer') });
});

export async function accessibleOrder(c: any, orderId: string, access?: string | null) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw notFound('Order');
  const o = await one<any>('SELECT * FROM orders WHERE id=$1', [orderId]);
  if (!o) throw notFound('Order');
  const u = c.get('user');
  const owner = u && o.user_id === u.id;
  const guest = access && o.guest_token_hash && sha256(access) === o.guest_token_hash;
  if (!owner && !guest) throw notFound('Order');
  return o;
}

export { rentalDays };
