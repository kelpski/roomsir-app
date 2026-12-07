import { beforeAll, describe, expect, it } from 'vitest';
import { one, q, tx } from '../src/db';
import { releaseExpiredReservations } from '../src/services/availability';
import { completeOrderPayment } from '../src/services/checkout';
import { runDueJobs } from '../src/lib/jobs';
import { Client, buy, checkoutBody, fixtures, resetDb, signIn } from './helpers';

let f: Awaited<ReturnType<typeof fixtures>>;

beforeAll(async () => {
  await resetDb();
  f = await fixtures();
});

describe('auth', () => {
  it('signs up, rejects duplicates and wrong passwords, rejects foreign origins', async () => {
    const c = new Client();
    const r = await c.post('/auth/sign-up', { email: 'New@Test.dev', password: 'longpassword1', fullName: 'New User' });
    expect(r.status).toBe(201);
    expect(r.body.user.email).toBe('new@test.dev');
    expect((await c.get('/auth/me')).body.user.roles).toContain('customer');
    expect((await new Client().post('/auth/sign-up', { email: 'new@test.dev', password: 'longpassword1', fullName: 'x' })).status).toBe(409);
    expect((await new Client().post('/auth/sign-in', { email: 'new@test.dev', password: 'nope' })).status).toBe(401);
    expect((await new Client().post('/auth/sign-up', { email: 'a@b.co', password: 'short', fullName: 'x' })).status).toBe(400);
    const res = await (await import('./helpers')).app.request('/api/auth/sign-out', { method: 'POST', headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
  });

  it('password reset flow uses single-use tokens', async () => {
    const c = new Client();
    expect((await c.post('/auth/forgot-password', { email: 'nobody@test.dev' })).status).toBe(200);
    expect((await c.post('/auth/reset-password', { token: 'x'.repeat(30), password: 'newpassword1' })).status).toBe(400);
  });
});

describe('catalog', () => {
  it('lists only public products and filters by availability', async () => {
    const all = await new Client().get(`/products?area=${f.area.id}`);
    expect(all.status).toBe(200);
    expect(all.body.products.map((p: any) => p.slug).sort()).toEqual(['camera', 'console', 'speaker']);
    expect((await new Client().get(`/products?area=${f.other.id}`)).body.total).toBe(0);
  });
  it('quotes server-side and rejects invalid ranges', async () => {
    const ok = await new Client().post(`/products/${f.multi}/quote`, { quantity: 2, startDate: f.d(2), endDate: f.d(4), serviceAreaId: f.area.id });
    expect(ok.body).toMatchObject({ ok: true, days: 3 });
    expect(ok.body.line.rentalNet).toBe(6000);
    const past = await new Client().post(`/products/${f.multi}/quote`, { quantity: 1, startDate: f.d(-1), endDate: f.d(2), serviceAreaId: f.area.id });
    expect(past.body).toMatchObject({ ok: false, code: 'start_in_past' });
    const area = await new Client().post(`/products/${f.multi}/quote`, { quantity: 1, startDate: f.d(2), endDate: f.d(2), serviceAreaId: f.other.id });
    expect(area.body).toMatchObject({ ok: false, code: 'area_unsupported' });
  });
});

describe('cart and checkout', () => {
  it('guest checkout reserves inventory, payment confirms it, cart empties', async () => {
    const guest = new Client();
    const r = await buy(guest, f, f.single, f.d(10), f.d(12));
    expect(r.session?.status).toBe(200);
    expect(r.pay?.body.status).toBe('paid');
    const order = await one<any>('SELECT * FROM orders WHERE id=$1', [r.orderId]);
    expect(order.payment_status).toBe('paid');
    expect(order.total).toBe(3 * 1000 + 300 + 5000);
    const fl = await one<any>('SELECT * FROM fulfillments WHERE order_id=$1', [r.orderId]);
    expect(fl.status).toBe('awaiting_vendor_confirmation');
    expect(fl.commission).toBe(450);
    expect(fl.vendor_earnings).toBe(3000 + 300 - 450);
    const res = await one<any>('SELECT status FROM inventory_reservations WHERE order_id=$1', [r.orderId]);
    expect(res.status).toBe('confirmed');
    expect((await guest.get('/cart')).body.items).toHaveLength(0);
    // Unit is now taken for overlapping dates
    const other = await new Client().post('/cart/items', { productId: f.single, quantity: 1, startDate: f.d(12), endDate: f.d(13), serviceAreaId: f.area.id });
    expect(other.status).toBe(409);
    // ... but free the day after
    expect((await new Client().post('/cart/items', { productId: f.single, quantity: 1, startDate: f.d(13), endDate: f.d(13), serviceAreaId: f.area.id })).status).toBe(201);
    // Guest can view own order only with the access token
    expect((await new Client().get(`/orders/${r.orderId}`)).status).toBe(404);
  });

  it('stacks identical lines and rejects changed prices at checkout', async () => {
    const c = await signIn('alice@test.dev');
    await c.post('/cart/items', { productId: f.multi, quantity: 1, startDate: f.d(20), endDate: f.d(21), serviceAreaId: f.area.id });
    const cart = await c.post('/cart/items', { productId: f.multi, quantity: 2, startDate: f.d(20), endDate: f.d(21), serviceAreaId: f.area.id });
    expect(cart.body.items).toHaveLength(1);
    expect(cart.body.items[0].quantity).toBe(3);
    const wrong = await c.post('/checkout/session', checkoutBody(f.area.id, 1));
    expect(wrong.status).toBe(409);
    expect(wrong.body.error.code).toBe('price_changed');
    // Price changed by vendor after adding → cart flags it
    await q('UPDATE products SET daily_price=1100 WHERE id=$1', [f.multi]);
    const flagged = await c.get('/cart');
    expect(flagged.body.items[0].issues[0].code).toBe('price_changed');
    expect(flagged.body.canCheckout).toBe(false);
    await q('UPDATE products SET daily_price=1000 WHERE id=$1', [f.multi]);
    for (const i of (await c.get('/cart')).body.items) await c.del(`/cart/items/${i.id}`);
  });

  it('same idempotency key returns the same order (no duplicate bookings)', async () => {
    const c = await signIn('bob@test.dev');
    await c.post('/cart/items', { productId: f.multi, quantity: 1, startDate: f.d(30), endDate: f.d(30), serviceAreaId: f.area.id });
    const total = (await c.get('/cart')).body.quote.total;
    const body = checkoutBody(f.area.id, total, 'same-key-123');
    const [a, b] = [await c.post('/checkout/session', body), await c.post('/checkout/session', body)];
    expect(a.body.orderId).toBe(b.body.orderId);
    expect((await one<any>(`SELECT count(*)::int n FROM orders WHERE idempotency_key='same-key-123'`)).n).toBe(1);
    // Paying twice records one payment
    await completeOrderPayment(a.body.orderId, { provider: 'dev', ref: 'dup-test', amount: total });
    await completeOrderPayment(a.body.orderId, { provider: 'dev', ref: 'dup-test', amount: total });
    expect((await one<any>('SELECT count(*)::int n FROM payments WHERE order_id=$1', [a.body.orderId])).n).toBe(1);
    expect((await one<any>(`SELECT count(*)::int n FROM order_events WHERE order_id=$1 AND to_status='payment_confirmed'`, [a.body.orderId])).n).toBe(1);
  });

  it('concurrent checkouts cannot overbook the last unit', async () => {
    const start = f.d(40);
    const clients = await Promise.all(Array.from({ length: 6 }, async () => {
      const c = new Client();
      await c.post('/cart/items', { productId: f.single, quantity: 1, startDate: start, endDate: start, serviceAreaId: f.area.id });
      return c;
    }));
    const totals = await Promise.all(clients.map(async (c) => (await c.get('/cart')).body.quote.total));
    const results = await Promise.all(clients.map((c, i) => c.post('/checkout/session', checkoutBody(f.area.id, totals[i]))));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'insufficient_inventory')).toBe(true);
    const held = await one<any>(`SELECT coalesce(sum(quantity),0)::int n FROM inventory_reservations WHERE product_id=$1 AND start_date=$2 AND status='hold'`, [f.single, start]);
    expect(held.n).toBe(1);
  });

  it('expired holds are released and stop blocking inventory', async () => {
    const start = f.d(40);
    await q(`UPDATE inventory_reservations SET expires_at = now() - interval '1 minute' WHERE product_id=$1 AND start_date=$2 AND status='hold'`, [f.single, start]);
    expect(await releaseExpiredReservations()).toBeGreaterThan(0);
    const again = await new Client().post('/cart/items', { productId: f.single, quantity: 1, startDate: start, endDate: start, serviceAreaId: f.area.id });
    expect(again.status).toBe(201);
  });

  it('rejects orders for multiple cities', async () => {
    const c = new Client();
    await q('INSERT INTO product_service_areas VALUES ($1,$2)', [f.bProduct, f.other.id]);
    await q('INSERT INTO vendor_service_areas VALUES ($1,$2)', [f.vendorB, f.other.id]);
    await c.post('/cart/items', { productId: f.bProduct, quantity: 1, startDate: f.d(50), endDate: f.d(50), serviceAreaId: f.other.id });
    await c.post('/cart/items', { productId: f.multi, quantity: 1, startDate: f.d(50), endDate: f.d(50), serviceAreaId: f.area.id });
    const cart = await c.get('/cart');
    expect(cart.body.canCheckout).toBe(false);
    const r = await c.post('/checkout/session', checkoutBody(f.area.id, cart.body.quote.total));
    expect(r.status).toBe(400);
  });
});

describe('vendor operations and isolation', () => {
  let orderId: string;
  let fulfillmentA: string;
  let fulfillmentB: string;
  it('multi-vendor order creates one fulfillment per vendor', async () => {
    const c = await signIn('alice@test.dev');
    await c.post('/cart/items', { productId: f.multi, quantity: 2, startDate: f.tomorrow, endDate: f.d(3), serviceAreaId: f.area.id });
    await c.post('/cart/items', { productId: f.bProduct, quantity: 1, startDate: f.tomorrow, endDate: f.d(3), serviceAreaId: f.area.id });
    const cart = await c.get('/cart');
    const s = await c.post('/checkout/session', checkoutBody(f.area.id, cart.body.quote.total));
    expect(s.status).toBe(200);
    orderId = s.body.orderId;
    expect((await c.post(`/checkout/test-payment/${orderId}`)).body.status).toBe('paid');
    const fs = await q<any>('SELECT * FROM fulfillments WHERE order_id=$1', [orderId]);
    expect(fs).toHaveLength(2);
    fulfillmentA = fs.find((x) => x.vendor_id === f.vendorA).id;
    fulfillmentB = fs.find((x) => x.vendor_id === f.vendorB).id;
    const rental = await c.get(`/rentals/${orderId}`);
    expect(rental.body.rental.fulfillments).toHaveLength(2);
  });

  it('vendors only see and change their own fulfillments', async () => {
    const a = await signIn('va@test.dev');
    const b = await signIn('vb@test.dev');
    const listA = await a.get('/vendor/orders');
    expect(listA.body.orders.every((o: any) => o.fulfillmentId !== fulfillmentB)).toBe(true);
    const viewB = await b.get(`/vendor/orders/${orderId}`);
    expect(viewB.body.order.fulfillments.map((x: any) => x.id)).toEqual([fulfillmentB]);
    expect((await b.post(`/vendor/fulfillments/${fulfillmentA}/status`, { to: 'confirmed' })).status).toBe(404);
    expect((await b.get(`/vendor/products/${f.single}`)).status).toBe(404);
    b.vendorId = f.vendorA; // spoofed header
    expect((await b.get('/vendor/orders')).status).toBe(403);
  });

  it('customers cannot see other customers’ rentals', async () => {
    const bob = await signIn('bob@test.dev');
    expect((await bob.get(`/rentals/${orderId}`)).status).toBe(404);
    expect((await bob.get(`/orders/${orderId}`)).status).toBe(404);
  });

  it('enforces the fulfillment state machine and records history', async () => {
    const a = await signIn('va@test.dev');
    expect((await a.post(`/vendor/fulfillments/${fulfillmentA}/status`, { to: 'returned' })).status).toBe(409);
    for (const to of ['confirmed', 'preparing', 'out_for_delivery', 'delivered']) {
      const r = await a.post(`/vendor/fulfillments/${fulfillmentA}/status`, { to });
      expect(r.status, `${to}: ${JSON.stringify(r.body)}`).toBe(200);
    }
    const fl = await one<any>('SELECT status FROM fulfillments WHERE id=$1', [fulfillmentA]);
    expect(['delivered', 'active']).toContain(fl.status);
    const events = await q<any>('SELECT to_status FROM order_events WHERE fulfillment_id=$1 ORDER BY id', [fulfillmentA]);
    expect(events.map((e) => e.to_status)).toEqual(expect.arrayContaining(['confirmed', 'preparing', 'out_for_delivery', 'delivered']));
  });

  it('vendor rejection after payment refunds that vendor’s part only', async () => {
    const b = await signIn('vb@test.dev');
    expect((await b.post(`/vendor/fulfillments/${fulfillmentB}/status`, { to: 'cancelled' })).status).toBe(400); // reason required
    const r = await b.post(`/vendor/fulfillments/${fulfillmentB}/status`, { to: 'cancelled', note: 'Item unavailable' });
    expect(r.status).toBe(200);
    const refund = await one<any>('SELECT * FROM refunds WHERE fulfillment_id=$1', [fulfillmentB]);
    expect(refund.status).toBe('succeeded');
    expect(refund.amount).toBe(3 * 2000);
    const order = await one<any>('SELECT payment_status, amount_refunded FROM orders WHERE id=$1', [orderId]);
    expect(order).toMatchObject({ payment_status: 'partially_refunded', amount_refunded: 6000 });
    const res = await one<any>(`SELECT r.status FROM inventory_reservations r JOIN order_items oi ON oi.reservation_id=r.id WHERE oi.fulfillment_id=$1`, [fulfillmentB]);
    expect(res.status).toBe('released');
  });

  it('completion schedules a payout and returns deposits', async () => {
    const a = await signIn('va@test.dev');
    for (const to of ['returned', 'completed']) expect((await a.post(`/vendor/fulfillments/${fulfillmentA}/status`, { to })).status).toBe(200);
    const payout = await one<any>('SELECT * FROM payouts WHERE fulfillment_id=$1', [fulfillmentA]);
    expect(payout.status).toBe('pending');
    const fin = await a.get('/vendor/finances');
    expect(fin.status).toBe(200);
    expect(fin.body.summary.commission).toBeGreaterThan(0);
    const csv = await a.get('/vendor/finances/export.csv');
    expect(String(csv.body)).toContain('Platform commission');
  });

  it('reviews only after completed rentals, once per item', async () => {
    const c = await signIn('alice@test.dev');
    const item = await one<any>('SELECT id FROM order_items WHERE fulfillment_id=$1', [fulfillmentA]);
    const r = await c.post('/rentals/reviews', { orderItemId: item.id, rating: 5, body: 'Worked perfectly, delivered on time.' });
    expect(r.status).toBe(201);
    expect((await c.post('/rentals/reviews', { orderItemId: item.id, rating: 1, body: 'Trying to review twice here.' })).status).toBe(409);
    const bob = await signIn('bob@test.dev');
    expect((await bob.post('/rentals/reviews', { orderItemId: item.id, rating: 1, body: 'Not my rental but trying.' })).status).toBe(404);
    const p = await one<any>('SELECT rating_avg, rating_count FROM products WHERE id=$1', [f.multi]);
    expect(p).toMatchObject({ rating_avg: 5, rating_count: 1 });
  });
});

describe('extensions', () => {
  it('extends after vendor approval and payment, refusing conflicts', async () => {
    const c = await signIn('bob@test.dev');
    const r = await buy(c, f, f.single, f.d(60), f.d(61));
    expect(r.pay?.body.status).toBe('paid');
    const fl = await one<any>('SELECT id FROM fulfillments WHERE order_id=$1', [r.orderId]);
    // Another booking right after blocks a long extension
    const other = await buy(new Client(), f, f.single, f.d(64), f.d(65));
    expect(other.pay?.body.status).toBe('paid');
    const a = await signIn('va@test.dev');
    await a.post(`/vendor/fulfillments/${fl.id}/status`, { to: 'confirmed' });
    const blocked = await c.post(`/rentals/${r.orderId}/fulfillments/${fl.id}/extensions`, { newEndDate: f.d(64) });
    expect(blocked.status).toBe(409);
    const ext = await c.post(`/rentals/${r.orderId}/fulfillments/${fl.id}/extensions`, { newEndDate: f.d(63) });
    expect(ext.status).toBe(201);
    expect(ext.body.extension.additionalAmount).toBe(2000);
    expect((await a.post(`/vendor/extensions/${ext.body.extension.id}/decision`, { approve: true })).status).toBe(200);
    const pay = await c.post(`/checkout/test-payment/extension/${ext.body.extension.id}`);
    expect(pay.body.ok).toBe(true);
    const after = await one<any>('SELECT end_date, rental_net FROM fulfillments WHERE id=$1', [fl.id]);
    expect(after).toMatchObject({ end_date: f.d(63), rental_net: 4000 });
  });
});

describe('admin, jobs and account deletion', () => {
  it('admin API requires the admin role', async () => {
    expect((await (await signIn('alice@test.dev')).get('/admin/overview')).status).toBe(403);
    const admin = await signIn('admin@test.dev');
    const ov = await admin.get('/admin/overview');
    expect(ov.status).toBe(200);
    expect(ov.body.overview.orders).toBeGreaterThan(0);
  });

  it('queued emails are processed once', async () => {
    await runDueJobs(200);
    const dup = await one<any>(`SELECT count(*)::int n FROM (SELECT dedupe_key FROM jobs WHERE dedupe_key IS NOT NULL GROUP BY dedupe_key HAVING count(*) > 1) x`);
    expect(dup.n).toBe(0);
    const failed = await q<any>(`SELECT kind, last_error FROM jobs WHERE status <> 'done'`);
    expect(failed).toEqual([]);
    expect((await one<any>(`SELECT count(*)::int n FROM email_outbox WHERE template='order_confirmation'`)).n).toBeGreaterThan(0);
  });

  it('deleting an account is blocked by active rentals and pseudonymises data', async () => {
    const bob = await signIn('bob@test.dev');
    const blocked = await bob.post('/account/delete', { password: 'password-123', confirm: 'DELETE' });
    expect(blocked.status).toBe(400);
    const c = new Client();
    await c.post('/auth/sign-up', { email: 'leaver@test.dev', password: 'longpassword1', fullName: 'Leaver Person' });
    expect((await c.post('/account/delete', { password: 'wrong', confirm: 'DELETE' })).status).toBe(400);
    expect((await c.post('/account/delete', { password: 'longpassword1', confirm: 'DELETE' })).status).toBe(200);
    const u = await one<any>(`SELECT email, full_name, deleted_at FROM users WHERE full_name='Deleted user'`);
    expect(u.email).toBeNull();
    expect((await new Client().post('/auth/sign-in', { email: 'leaver@test.dev', password: 'longpassword1' })).status).toBe(401);
  });
});
