import { Hono } from 'hono';
import { z } from 'zod';
import { rentalBucket, reviewSchema, supportTicketSchema, isoDate, addDaysIso, todayInZone, type FulfillmentStatus } from '@roomsir/validation';
import { env } from '../env';
import { one, q } from '../db';
import { body, badRequest, conflict, notFound } from '../lib/http';
import { requireUser } from '../lib/auth';
import { audit } from '../lib/audit';
import { updateOrderStatus } from '../services/orders';
import { requestExtension, payExtension } from '../services/extensions';

export const rentals = new Hono();

/** Shared order shape for customers and vendors (vendor view is scoped to one fulfillment). */
export async function orderDto(orderId: string, view: 'customer' | 'vendor', vendorId?: string) {
  const o = await one<any>(
    `SELECT o.*, a.name AS area_name, a.timezone, h.name AS hotel_name, h.is_partner AS hotel_partner FROM orders o
       JOIN service_areas a ON a.id=o.service_area_id LEFT JOIN hotels h ON h.id=o.hotel_id WHERE o.id=$1`,
    [orderId],
  );
  if (!o) return null;
  const fs = await q<any>(
    `SELECT f.*, v.name AS vendor_name, v.slug AS vendor_slug, v.contact_phone AS vendor_phone, v.contact_email AS vendor_email, v.collection_arrangements
       FROM fulfillments f JOIN vendor_profiles v ON v.id=f.vendor_id WHERE f.order_id=$1 ${vendorId ? 'AND f.vendor_id=$2' : ''} ORDER BY v.name`,
    vendorId ? [orderId, vendorId] : [orderId],
  );
  const items = await q<any>(
    `SELECT oi.*, p.slug, p.return_instructions, (SELECT id FROM reviews r WHERE r.order_item_id=oi.id) AS review_id
       FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=$1 ORDER BY oi.created_at`,
    [orderId],
  );
  const events = await q<any>(
    `SELECT e.*, v.name AS vendor_name FROM order_events e LEFT JOIN fulfillments f ON f.id=e.fulfillment_id LEFT JOIN vendor_profiles v ON v.id=f.vendor_id
      WHERE e.order_id=$1 ${vendorId ? 'AND (e.fulfillment_id IS NULL OR f.vendor_id=$2)' : ''} ORDER BY e.created_at, e.id`,
    vendorId ? [orderId, vendorId] : [orderId],
  );
  const deliveries = await q<any>(`SELECT d.* FROM deliveries d JOIN fulfillments f ON f.id=d.fulfillment_id WHERE f.order_id=$1`, [orderId]);
  const extensions = await q<any>(`SELECT * FROM rental_extensions WHERE order_id=$1 ORDER BY created_at DESC`, [orderId]);
  const refunds = view === 'customer' ? await q<any>(`SELECT id, amount, deposit_portion, reason, status, created_at FROM refunds WHERE order_id=$1 ORDER BY created_at`, [orderId]) : [];
  const payments = view === 'customer' ? await q<any>(`SELECT id, kind, provider, amount, currency, status, receipt_url, created_at FROM payments WHERE order_id=$1 ORDER BY created_at`, [orderId]) : [];
  const disputes = await q<any>(`SELECT id, fulfillment_id, kind, status, description, created_at FROM disputes WHERE order_id=$1`, [orderId]);
  const today = todayInZone(o.timezone);
  const statuses = fs.map((f) => f.status as FulfillmentStatus);
  const bucket = statuses.length && statuses.every((s) => s === 'cancelled') ? 'cancelled' : (['active', 'upcoming', 'completed'] as const).find((b) => statuses.some((s) => s !== 'cancelled' && rentalBucket(s) === b)) ?? 'upcoming';

  return {
    id: o.id,
    number: o.number,
    createdAt: o.created_at,
    paidAt: o.paid_at,
    paymentStatus: o.payment_status,
    paymentProvider: o.payment_provider,
    currency: o.currency,
    bucket,
    totals: view === 'customer'
      ? { rentalSubtotal: o.rental_subtotal, quantityDiscounts: o.quantity_discounts, deliveryFees: o.delivery_fees, promoCode: o.promo_code, promoDiscount: o.promo_discount, deposits: o.deposits, tax: o.tax, taxRateBps: o.tax_rate_bps, total: o.total, refunded: o.amount_refunded }
      : null,
    customer: view === 'customer' || fs.some((f) => !['pending_payment', 'cancelled'].includes(f.status)) ? { name: o.customer_name, email: view === 'customer' ? o.customer_email : null, phone: o.customer_phone } : null,
    delivery: {
      serviceAreaId: o.service_area_id,
      areaName: o.area_name,
      timezone: o.timezone,
      hotelId: o.hotel_id,
      hotelName: o.hotel_name,
      hotelIsPartner: o.hotel_partner,
      accommodationName: o.accommodation_name,
      address: o.delivery_address,
      roomNumber: o.room_number,
      instructions: o.delivery_instructions,
    },
    notes: o.notes,
    startDate: o.start_date,
    endDate: o.end_date,
    today,
    fulfillments: fs.map((f) => ({
      id: f.id,
      vendorId: f.vendor_id,
      vendorName: f.vendor_name,
      vendorSlug: f.vendor_slug,
      vendorContact: !['pending_payment', 'cancelled'].includes(f.status) ? { phone: f.vendor_phone, email: f.vendor_email } : null,
      collectionArrangements: f.collection_arrangements,
      status: f.status,
      startDate: f.start_date,
      endDate: f.end_date,
      cancelReason: f.cancel_reason,
      canCancel: view === 'customer' && ['awaiting_vendor_confirmation', 'confirmed'].includes(f.status) && today <= addDaysIso(f.start_date, -2),
      canExtend: view === 'customer' && ['confirmed', 'preparing', 'out_for_delivery', 'delivered', 'active'].includes(f.status) && !extensions.some((e) => e.fulfillment_id === f.id && ['requested', 'awaiting_payment'].includes(e.status)),
      finance: view === 'vendor'
        ? { rentalNet: f.rental_net, deliveryFee: f.delivery_fee, deposit: f.deposit, commission: f.commission, commissionBps: f.commission_bps, vendorEarnings: f.vendor_earnings, refunded: f.refunded_amount, depositRefunded: f.deposit_refunded }
        : { deposit: f.deposit, depositRefunded: f.deposit_refunded },
      deliveries: deliveries.filter((d) => d.fulfillment_id === f.id).map((d) => ({ kind: d.kind, date: d.scheduled_date, status: d.status, completedAt: d.completed_at })),
      items: items
        .filter((i) => i.fulfillment_id === f.id)
        .map((i) => ({
          id: i.id,
          productId: i.product_id,
          productSlug: i.slug,
          name: i.product_name,
          image: i.product_image,
          quantity: i.quantity,
          startDate: i.start_date,
          endDate: i.end_date,
          days: i.days,
          unitPrice: i.unit_price,
          rentalNet: i.rental_net,
          deposit: i.deposit,
          returnInstructions: i.return_instructions,
          reviewId: i.review_id,
          canReview: view === 'customer' && !i.review_id && ['returned', 'completed'].includes(f.status),
        })),
    })),
    timeline: events.map((e) => ({ id: e.id, kind: e.kind, from: e.from_status, to: e.to_status, actor: e.actor_type, note: e.note, vendorName: e.vendor_name, at: e.created_at })),
    extensions: extensions
      .filter((e) => !vendorId || fs.some((f) => f.id === e.fulfillment_id))
      .map((e) => ({ id: e.id, fulfillmentId: e.fulfillment_id, previousEndDate: e.previous_end_date, newEndDate: e.new_end_date, additionalAmount: e.additional_amount, status: e.status, vendorNote: e.vendor_note, createdAt: e.created_at })),
    refunds: refunds.map((r) => ({ id: r.id, amount: r.amount, depositPortion: r.deposit_portion, reason: r.reason, status: r.status, createdAt: r.created_at })),
    payments: payments.map((p) => ({ id: p.id, kind: p.kind, provider: p.provider, amount: p.amount, status: p.status, receiptUrl: p.receipt_url, createdAt: p.created_at })),
    disputes: disputes.map((d) => ({ id: d.id, fulfillmentId: d.fulfillment_id, kind: d.kind, status: d.status, description: d.description, createdAt: d.created_at })),
  };
}

rentals.get('/', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>(`SELECT id FROM orders WHERE user_id=$1 AND payment_status <> 'pending' ORDER BY start_date DESC, created_at DESC LIMIT 200`, [u.id]);
  const orders = [];
  for (const r of rows) {
    const o = await orderDto(r.id, 'customer');
    if (o && !(o.paymentStatus === 'expired' && o.bucket === 'cancelled' && !o.paidAt)) orders.push(o);
  }
  return c.json({ rentals: orders });
});

async function ownOrder(c: any) {
  const u = requireUser(c);
  const o = await one<any>('SELECT * FROM orders WHERE id=$1 AND user_id=$2', [c.req.param('id'), u.id]);
  if (!o) throw notFound('Rental');
  return { u, o };
}

rentals.get('/:id', async (c) => {
  const { o } = await ownOrder(c);
  return c.json({ rental: await orderDto(o.id, 'customer') });
});

rentals.post('/:id/fulfillments/:fid/cancel', async (c) => {
  const { u, o } = await ownOrder(c);
  const { reason } = await body(c, z.object({ reason: z.string().trim().max(500).optional() }));
  await updateOrderStatus({ fulfillmentId: c.req.param('fid'), to: 'cancelled', actor: 'customer', customerUserId: u.id, actorUserId: u.id, note: reason || 'Cancelled by customer' });
  return c.json({ rental: await orderDto(o.id, 'customer') });
});

rentals.post('/:id/fulfillments/:fid/extensions', async (c) => {
  const { u, o } = await ownOrder(c);
  const { newEndDate } = await body(c, z.object({ newEndDate: isoDate }));
  const ext = await requestExtension({ orderId: o.id, fulfillmentId: c.req.param('fid'), userId: u.id, newEndDate });
  return c.json({ extension: { id: ext.id, status: ext.status, additionalAmount: ext.additional_amount } }, 201);
});

rentals.post('/:id/extensions/:eid/pay', async (c) => {
  const { u } = await ownOrder(c);
  return c.json(await payExtension({ extensionId: c.req.param('eid'), userId: u.id }));
});

rentals.post('/:id/extensions/:eid/cancel', async (c) => {
  const { o } = await ownOrder(c);
  const ext = await one<any>(`UPDATE rental_extensions SET status='cancelled', decided_at=now() WHERE id=$1 AND order_id=$2 AND status IN ('requested','awaiting_payment') RETURNING *`, [c.req.param('eid'), o.id]);
  if (!ext) throw conflict('not_cancellable', 'This extension can no longer be cancelled.');
  await q(`UPDATE inventory_reservations SET status='released' WHERE id = ANY($1::uuid[]) AND status='hold'`, [ext.hold_reservation_ids]);
  return c.json({ ok: true });
});

rentals.post('/:id/disputes', async (c) => {
  const { u, o } = await ownOrder(c);
  const input = await body(c, z.object({ fulfillmentId: z.string().uuid(), kind: z.enum(['damage', 'missing_item', 'not_delivered', 'quality', 'billing', 'other']), description: z.string().trim().min(10).max(3000) }));
  const f = await one<any>('SELECT * FROM fulfillments WHERE id=$1 AND order_id=$2', [input.fulfillmentId, o.id]);
  if (!f) throw notFound('Rental');
  const ticket = await one<any>(`INSERT INTO support_tickets(user_id, vendor_id, order_id, kind, subject) VALUES ($1,$2,$3,'dispute',$4) RETURNING id`, [u.id, f.vendor_id, o.id, `Issue reported: ${input.kind.replace('_', ' ')}`]);
  await q(`INSERT INTO support_messages(ticket_id, author_user_id, author_role, body) VALUES ($1,$2,'customer',$3)`, [ticket.id, u.id, input.description]);
  const d = await one<any>(`INSERT INTO disputes(order_id, fulfillment_id, opened_by, opened_by_role, kind, description, support_ticket_id) VALUES ($1,$2,$3,'customer',$4,$5,$6) RETURNING id`, [o.id, f.id, u.id, input.kind, input.description, ticket.id]);
  await audit('dispute.opened', 'dispute', d.id, { kind: input.kind }, { c, role: 'customer' });
  return c.json({ disputeId: d.id, ticketId: ticket.id }, 201);
});

// ───────── reviews ─────────
rentals.post('/reviews', async (c) => {
  const u = requireUser(c);
  const input = await body(c, reviewSchema);
  const it = await one<any>(
    `SELECT oi.*, f.status, f.vendor_id, o.user_id FROM order_items oi JOIN fulfillments f ON f.id=oi.fulfillment_id JOIN orders o ON o.id=oi.order_id WHERE oi.id=$1`,
    [input.orderItemId],
  );
  if (!it || it.user_id !== u.id) throw notFound('Rental item');
  if (!['returned', 'completed'].includes(it.status)) throw badRequest('not_eligible', 'You can review an item once the rental has been returned.');
  if (input.imageIds.length) {
    const owned = await one<any>(`SELECT count(*)::int n FROM files WHERE id = ANY($1::uuid[]) AND owner_user_id=$2 AND kind='review_image'`, [input.imageIds, u.id]);
    if (owned.n !== input.imageIds.length) throw badRequest('invalid_images', 'Invalid review images.');
  }
  try {
    const r = await one<any>(
      `INSERT INTO reviews(product_id, vendor_id, order_item_id, user_id, author_name, rating, title, body, image_file_ids, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, status`,
      [it.product_id, it.vendor_id, it.id, u.id, shortName(u.fullName), input.rating, input.title ?? null, input.body, input.imageIds, env.REVIEW_MODERATION ? 'pending' : 'approved'],
    );
    return c.json({ review: r }, 201);
  } catch (e: any) {
    if (e?.code === '23505') throw conflict('already_reviewed', 'You already reviewed this rental.');
    throw e;
  }
});

function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  if (!parts[0]) return 'Roomsir guest';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

// ───────── support ─────────
rentals.post('/support/tickets', async (c) => {
  const u = requireUser(c);
  const input = await body(c, supportTicketSchema);
  if (input.orderId) {
    const own = await one('SELECT 1 FROM orders WHERE id=$1 AND user_id=$2', [input.orderId, u.id]);
    if (!own) throw notFound('Order');
  }
  const t = await one<any>(`INSERT INTO support_tickets(user_id, order_id, kind, subject) VALUES ($1,$2,$3,$4) RETURNING *`, [u.id, input.orderId ?? null, input.kind, input.subject]);
  await q(`INSERT INTO support_messages(ticket_id, author_user_id, author_role, body) VALUES ($1,$2,'customer',$3)`, [t.id, u.id, input.message]);
  return c.json({ ticket: { id: t.id, status: t.status } }, 201);
});
rentals.get('/support/tickets', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>(
    `SELECT t.*, (SELECT count(*)::int FROM support_messages m WHERE m.ticket_id=t.id) AS messages FROM support_tickets t WHERE t.user_id=$1 AND t.vendor_id IS NULL ORDER BY t.created_at DESC`,
    [u.id],
  );
  return c.json({ tickets: rows.map((t) => ({ id: t.id, subject: t.subject, kind: t.kind, status: t.status, orderId: t.order_id, messages: t.messages, createdAt: t.created_at })) });
});
