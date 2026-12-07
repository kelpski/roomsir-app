import { addDaysIso, quoteLine, rentalDays, formatMoney, validateRentalRange, type PricingConfig } from '@roomsir/validation';
import { env } from '../env';
import { one, q, tx } from '../db';
import { badRequest, conflict, notFound } from '../lib/http';
import { stripe } from '../lib/stripe';
import { notify, notifyVendorTeam } from '../lib/notify';
import { audit } from '../lib/audit';
import { reserveExtension } from './availability';
import { processRefund } from './refunds';

const EXTENDABLE = ['confirmed', 'preparing', 'out_for_delivery', 'delivered', 'active'];

/** Price difference for moving the end date of every item in a fulfillment. */
async function extensionQuote(fulfillmentId: string, newEnd: string) {
  const items = await q<any>('SELECT * FROM order_items WHERE fulfillment_id=$1', [fulfillmentId]);
  let additional = 0;
  const perItem = items.map((it) => {
    const pricing = it.pricing_snapshot as PricingConfig;
    const oldQ = quoteLine(pricing, it.days, it.quantity);
    const newQ = quoteLine(pricing, rentalDays(it.start_date, newEnd), it.quantity);
    const diff = Math.max(0, newQ.rentalNet - oldQ.rentalNet);
    additional += diff;
    return { item: it, diff, newDays: rentalDays(it.start_date, newEnd), newQ };
  });
  return { additional, perItem };
}

/** extendRental (step 1): customer requests a later end date. */
export async function requestExtension(input: { orderId: string; fulfillmentId: string; userId: string; newEndDate: string }) {
  const f = await one<any>(
    `SELECT f.*, o.user_id, o.currency, o.number, a.timezone, v.auto_accept_orders FROM fulfillments f JOIN orders o ON o.id=f.order_id
       JOIN service_areas a ON a.id=o.service_area_id JOIN vendor_profiles v ON v.id=f.vendor_id WHERE f.id=$1 AND f.order_id=$2`,
    [input.fulfillmentId, input.orderId],
  );
  if (!f || f.user_id !== input.userId) throw notFound('Rental');
  if (!EXTENDABLE.includes(f.status)) throw badRequest('not_extendable', 'This rental can no longer be extended.');
  if (input.newEndDate <= f.end_date) throw badRequest('invalid_date', 'Choose a date after the current end date.');
  const items = await q<any>('SELECT oi.*, p.max_rental_days, p.status AS product_status FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.fulfillment_id=$1', [f.id]);
  for (const it of items) {
    const v = validateRentalRange(it.start_date, input.newEndDate, { maxDays: it.max_rental_days, timeZone: f.timezone }, new Date(`${it.start_date}T12:00:00Z`));
    if (!v.ok && v.error === 'above_max_days') throw badRequest('above_max_days', `${it.product_name}: ${v.message}`);
  }
  const { additional } = await extensionQuote(f.id, input.newEndDate);
  const needsApproval = !f.auto_accept_orders;
  const ext = await tx(async (db) => {
    const holdUntil = new Date(Date.now() + 24 * 3600_000);
    const holds: string[] = [];
    for (const it of [...items].sort((a, b) => (a.product_id < b.product_id ? -1 : 1))) {
      holds.push(await reserveExtension(db, it.product_id, it.quantity, addDaysIso(f.end_date, 1), input.newEndDate, holdUntil, f.order_id));
    }
    try {
      return await one<any>(
        `INSERT INTO rental_extensions(order_id, fulfillment_id, requested_by, previous_end_date, new_end_date, additional_amount, currency, status, hold_reservation_ids)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [f.order_id, f.id, input.userId, f.end_date, input.newEndDate, additional, f.currency, needsApproval ? 'requested' : 'awaiting_payment', holds],
        db,
      );
    } catch (e: any) {
      if (e?.code === '23505') throw conflict('extension_pending', 'There is already an open extension request for this rental.');
      throw e;
    }
  });
  if (needsApproval) {
    await notifyVendorTeam(f.vendor_id, {
      kind: 'extension_request',
      title: `Extension requested for ${f.number}`,
      body: `New end date ${input.newEndDate} (+${formatMoney(additional, f.currency)}).`,
      link: '/vendor/orders',
      dedupeKey: `ext_req:${ext.id}`,
      email: { category: 'vendor', template: 'extension_request', content: { subject: `Extension request for ${f.number}`, heading: 'A guest wants to keep their rental longer', paragraphs: [`Requested new end date: ${input.newEndDate}. Additional rental: ${formatMoney(additional, f.currency)}.`], cta: { label: 'Review request', url: `${env.APP_URL}/vendor/orders` } } },
    });
  }
  await audit('extension.requested', 'rental_extension', ext.id, { additional }, { actorId: input.userId, role: 'customer' });
  return ext;
}

/** Vendor approves (→ awaiting payment) or rejects an extension. */
export async function decideExtension(input: { extensionId: string; vendorId: string; userId: string; approve: boolean; note?: string | null }) {
  const ext = await one<any>(`SELECT e.*, f.vendor_id, o.user_id, o.number FROM rental_extensions e JOIN fulfillments f ON f.id=e.fulfillment_id JOIN orders o ON o.id=e.order_id WHERE e.id=$1`, [input.extensionId]);
  if (!ext || ext.vendor_id !== input.vendorId) throw notFound('Extension');
  if (ext.status !== 'requested') throw conflict('already_decided', 'This request was already handled.');
  if (input.approve) {
    await q(`UPDATE rental_extensions SET status='awaiting_payment', vendor_note=$2, decided_at=now() WHERE id=$1`, [ext.id, input.note ?? null]);
    await q(`UPDATE inventory_reservations SET expires_at = now() + interval '24 hours' WHERE id = ANY($1::uuid[]) AND status='hold'`, [ext.hold_reservation_ids]);
  } else {
    await q(`UPDATE rental_extensions SET status='rejected', vendor_note=$2, decided_at=now() WHERE id=$1`, [ext.id, input.note ?? null]);
    await q(`UPDATE inventory_reservations SET status='released' WHERE id = ANY($1::uuid[]) AND status='hold'`, [ext.hold_reservation_ids]);
  }
  if (ext.user_id)
    await notify({ userId: ext.user_id, kind: 'extension_update', title: input.approve ? `Extension approved for ${ext.number}` : `Extension declined for ${ext.number}`, body: input.approve ? 'Complete the payment to confirm your new end date.' : (input.note ?? 'The vendor cannot extend this rental.'), link: `/rentals/${ext.order_id}`, dedupeKey: `ext_dec:${ext.id}` });
  await audit(input.approve ? 'extension.approved' : 'extension.rejected', 'rental_extension', ext.id, {}, { actorId: input.userId, role: 'vendor' });
}

/** Starts payment for an approved extension. */
export async function payExtension(input: { extensionId: string; userId: string }) {
  const ext = await one<any>(`SELECT e.*, o.user_id, o.number, o.customer_email FROM rental_extensions e JOIN orders o ON o.id=e.order_id WHERE e.id=$1`, [input.extensionId]);
  if (!ext || ext.user_id !== input.userId) throw notFound('Extension');
  if (ext.status !== 'awaiting_payment') throw conflict('not_payable', 'This extension is not awaiting payment.');
  if (ext.additional_amount === 0) {
    await completeExtension(ext.id, { provider: 'dev', ref: `free_${ext.id}`, amount: 0 });
    return { redirectUrl: null, completed: true };
  }
  const s = stripe();
  if (!s) return { redirectUrl: `${env.APP_URL}/checkout/test-payment/extension/${ext.id}`, completed: false };
  const session = await s.checkout.sessions.create(
    {
      mode: 'payment',
      customer_email: ext.customer_email,
      line_items: [{ quantity: 1, price_data: { currency: ext.currency.toLowerCase(), unit_amount: ext.additional_amount, product_data: { name: `Rental extension ${ext.number}`, description: `New end date ${ext.new_end_date}` } } }],
      metadata: { kind: 'extension', extension_id: ext.id, order_id: ext.order_id },
      payment_intent_data: { transfer_group: ext.order_id, metadata: { kind: 'extension', extension_id: ext.id } },
      success_url: `${env.APP_URL}/rentals/${ext.order_id}?extension=paid`,
      cancel_url: `${env.APP_URL}/rentals/${ext.order_id}`,
    },
    { idempotencyKey: `ext-checkout-${ext.id}` },
  );
  await q('UPDATE rental_extensions SET stripe_checkout_session_id=$2 WHERE id=$1', [ext.id, session.id]);
  return { redirectUrl: session.url, completed: false };
}

/** extendRental (final step): verified payment → confirm reservations and move dates. Idempotent. */
export async function completeExtension(extensionId: string, payment: { provider: 'stripe' | 'dev'; ref: string; amount: number; paymentIntentId?: string | null }) {
  const outcome = await tx(async (db) => {
    const ext = await one<any>('SELECT * FROM rental_extensions WHERE id=$1 FOR UPDATE', [extensionId], db);
    if (!ext) throw notFound('Extension');
    if (ext.status === 'approved') return { ok: true, ext, fresh: false };
    if (payment.amount > 0) {
      const p = await one<any>(
        `INSERT INTO payments(order_id, kind, extension_id, provider, provider_ref, amount, currency, status) VALUES ($1,'extension',$2,$3,$4,$5,$6,'succeeded') ON CONFLICT (provider, provider_ref) DO NOTHING RETURNING id`,
        [ext.order_id, ext.id, payment.provider, payment.ref, payment.amount, ext.currency],
        db,
      );
      if (!p) return { ok: true, ext, fresh: false };
    }
    // Holds may have expired: re-check that the added dates are still free.
    const live = await q<any>(`SELECT id FROM inventory_reservations WHERE id = ANY($1::uuid[]) AND (status='confirmed' OR (status='hold' AND expires_at > now()))`, [ext.hold_reservation_ids], db);
    if (live.length !== ext.hold_reservation_ids.length) {
      const items = await q<any>('SELECT * FROM order_items WHERE fulfillment_id=$1 ORDER BY product_id', [ext.fulfillment_id], db);
      try {
        await db.query('SAVEPOINT ext');
        await q(`UPDATE inventory_reservations SET status='released' WHERE id = ANY($1::uuid[])`, [ext.hold_reservation_ids], db);
        const ids: string[] = [];
        for (const it of items) ids.push(await reserveExtension(db, it.product_id, it.quantity, addDaysIso(ext.previous_end_date, 1), ext.new_end_date, new Date(Date.now() + 3600_000), ext.order_id));
        await q('UPDATE rental_extensions SET hold_reservation_ids=$2 WHERE id=$1', [ext.id, ids], db);
        ext.hold_reservation_ids = ids;
        await db.query('RELEASE SAVEPOINT ext');
      } catch {
        await db.query('ROLLBACK TO SAVEPOINT ext');
        await q(`UPDATE rental_extensions SET status='cancelled', decided_at=now() WHERE id=$1`, [ext.id], db);
        return { ok: false, ext, fresh: true };
      }
    }
    await q(`UPDATE inventory_reservations SET status='confirmed', expires_at=NULL WHERE id = ANY($1::uuid[])`, [ext.hold_reservation_ids], db);
    const { perItem, additional } = await extensionQuote(ext.fulfillment_id, ext.new_end_date);
    for (const p of perItem) {
      await q(`UPDATE order_items SET end_date=$2, days=$3, unit_price=$4, rental_gross=$5, quantity_discount=$6, rental_net=$7 WHERE id=$1`, [p.item.id, ext.new_end_date, p.newDays, p.newQ.unitPrice, p.newQ.rentalGross, p.newQ.quantityDiscount, p.newQ.rentalNet], db);
    }
    const f = await one<any>(`SELECT * FROM fulfillments WHERE id=$1 FOR UPDATE`, [ext.fulfillment_id], db);
    const commissionAdd = Math.floor((additional * f.commission_bps + 5000) / 10000);
    await q(
      `UPDATE fulfillments SET end_date=$2, rental_net=rental_net+$3, commission=commission+$4, vendor_earnings=vendor_earnings+$3-$4 WHERE id=$1`,
      [f.id, ext.new_end_date, additional, commissionAdd],
      db,
    );
    await q(`UPDATE commissions SET base_amount=base_amount+$2, amount=amount+$3, adjusted_amount=adjusted_amount+$3 WHERE fulfillment_id=$1`, [f.id, additional, commissionAdd], db);
    await q(`UPDATE orders SET end_date=GREATEST(end_date,$2), rental_subtotal=rental_subtotal+$3, total=total+$3, platform_revenue=platform_revenue+$4 WHERE id=$1`, [ext.order_id, ext.new_end_date, additional, commissionAdd], db);
    await q(`UPDATE deliveries SET scheduled_date=$2 WHERE fulfillment_id=$1 AND kind='collection'`, [f.id, ext.new_end_date], db);
    await q(`UPDATE rental_extensions SET status='approved', decided_at=coalesce(decided_at, now()) WHERE id=$1`, [ext.id], db);
    await q(`INSERT INTO order_events(order_id, fulfillment_id, kind, actor_type, note) VALUES ($1,$2,'extension','system',$3)`, [ext.order_id, f.id, `Rental extended to ${ext.new_end_date}`], db);
    return { ok: true, ext, fresh: true, vendorId: f.vendor_id };
  });
  if (!outcome.ok && outcome.fresh && payment.amount > 0) {
    await processRefund({ orderId: outcome.ext.order_id, amount: payment.amount, depositPortion: 0, reason: 'Extension dates were no longer available', idempotencyKey: `ext-refund-${extensionId}`, actor: 'system' });
  }
  if (outcome.ok && outcome.fresh) {
    const o = await one<any>('SELECT user_id, number FROM orders WHERE id=$1', [outcome.ext.order_id]);
    if (o.user_id) await notify({ userId: o.user_id, kind: 'extension_update', title: `Rental ${o.number} extended`, body: `New end date: ${outcome.ext.new_end_date}.`, link: `/rentals/${outcome.ext.order_id}`, dedupeKey: `ext_done:${extensionId}` });
    if ((outcome as any).vendorId) await notifyVendorTeam((outcome as any).vendorId, { kind: 'extension_confirmed', title: `Extension confirmed for ${o.number}`, body: `Collect on ${outcome.ext.new_end_date}.`, link: '/vendor/orders', dedupeKey: `ext_done_v:${extensionId}` });
  }
  return outcome;
}
