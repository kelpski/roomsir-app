import { canTransition, FULFILLMENT_LABELS, todayInZone, addDaysIso, type Actor, type FulfillmentStatus } from '@roomsir/validation';
import { env } from '../env';
import { one, q, tx } from '../db';
import { badRequest, conflict, notFound } from '../lib/http';
import { notify, emailTo, appLink } from '../lib/notify';
import { audit } from '../lib/audit';
import { processRefund, fulfillmentRefundable } from './refunds';

const CUSTOMER_VISIBLE: FulfillmentStatus[] = ['confirmed', 'out_for_delivery', 'delivered', 'awaiting_collection', 'returned', 'completed', 'cancelled'];

export interface StatusChange {
  fulfillmentId: string;
  to: FulfillmentStatus;
  actor: Actor;
  actorUserId?: string | null;
  note?: string | null;
  /** For vendor actors: the vendor the caller is acting for (tenant check). */
  vendorId?: string;
  /** For customer actors: the order owner check. */
  customerUserId?: string;
}

/**
 * updateOrderStatus — the only way fulfillment status changes. Validates the
 * transition for the actor, records history and runs side effects.
 */
export async function updateOrderStatus(ch: StatusChange) {
  const res = await tx(async (db) => {
    const f = await one<any>(
      `SELECT f.*, o.user_id, o.number, o.customer_email, o.id AS oid, a.timezone FROM fulfillments f JOIN orders o ON o.id=f.order_id
         JOIN service_areas a ON a.id=o.service_area_id WHERE f.id=$1 FOR UPDATE OF f`,
      [ch.fulfillmentId],
      db,
    );
    if (!f) throw notFound('Order');
    if (ch.actor === 'vendor' && f.vendor_id !== ch.vendorId) throw notFound('Order');
    if (ch.actor === 'customer' && f.user_id !== ch.customerUserId) throw notFound('Order');
    const from = f.status as FulfillmentStatus;
    if (from === ch.to) return { f, from, changed: false };
    if (!canTransition(from, ch.to, ch.actor)) throw conflict('invalid_transition', `Cannot change status from “${FULFILLMENT_LABELS[from]}” to “${FULFILLMENT_LABELS[ch.to]}”.`);

    const today = todayInZone(f.timezone);
    if (ch.to === 'delivered' && today < addDaysIso(f.start_date, -1)) throw badRequest('too_early', 'Delivery can be confirmed from the day before the rental starts.');
    if (ch.actor === 'customer' && ch.to === 'cancelled') {
      // Free cancellation until 48 hours before the start date (configurable policy).
      if (today > addDaysIso(f.start_date, -2)) throw badRequest('cancellation_window_closed', 'Free cancellation closes 48 hours before the rental starts. Please contact support.');
    }

    let target: FulfillmentStatus = ch.to;
    // A delivered rental becomes active automatically once the start date is reached.
    if (ch.to === 'delivered' && today >= f.start_date) target = 'active';
    const stamps: Record<string, string> = { confirmed: 'confirmed_at', delivered: 'delivered_at', active: 'delivered_at', returned: 'returned_at', completed: 'completed_at', cancelled: 'cancelled_at' };
    const stamp = stamps[target];
    await q(
      `UPDATE fulfillments SET status=$2 ${stamp ? `, ${stamp} = coalesce(${stamp}, now())` : ''} ${target === 'cancelled' ? ', cancel_reason=$3' : ''} WHERE id=$1`,
      target === 'cancelled' ? [f.id, target, ch.note ?? `Cancelled by ${ch.actor}`] : [f.id, target],
      db,
    );
    await q(
      `INSERT INTO order_events(order_id, fulfillment_id, from_status, to_status, actor_type, actor_user_id, note) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [f.order_id, f.id, from, target, ch.actor, ch.actorUserId ?? null, ch.note ?? null],
      db,
    );
    if (target !== ch.to)
      await q(`INSERT INTO order_events(order_id, fulfillment_id, from_status, to_status, actor_type) VALUES ($1,$2,'delivered','active','system')`, [f.order_id, f.id], db);

    // Side effects inside the transaction
    if (target === 'out_for_delivery') await q(`UPDATE deliveries SET status='in_progress' WHERE fulfillment_id=$1 AND kind='delivery'`, [f.id], db);
    if (target === 'delivered' || target === 'active') await q(`UPDATE deliveries SET status='done', completed_at=now() WHERE fulfillment_id=$1 AND kind='delivery'`, [f.id], db);
    if (target === 'returned') {
      await q(`UPDATE deliveries SET status='done', completed_at=now() WHERE fulfillment_id=$1 AND kind='collection'`, [f.id], db);
      await q(`UPDATE inventory_reservations r SET status='completed' FROM order_items oi WHERE oi.fulfillment_id=$1 AND r.id=oi.reservation_id`, [f.id], db);
      await q(`UPDATE inventory_reservations SET status='completed' WHERE order_id=$1 AND status='confirmed' AND product_id IN (SELECT product_id FROM order_items WHERE fulfillment_id=$2)`, [f.order_id, f.id], db);
    }
    if (target === 'cancelled') {
      await q(`UPDATE inventory_reservations r SET status='released' FROM order_items oi WHERE oi.fulfillment_id=$1 AND r.order_id=oi.order_id AND r.product_id=oi.product_id AND r.status IN ('hold','confirmed')`, [f.id], db);
      await q(`UPDATE deliveries SET status='cancelled' WHERE fulfillment_id=$1`, [f.id], db);
      await q(`UPDATE payouts SET status='cancelled' WHERE fulfillment_id=$1 AND status IN ('pending','scheduled')`, [f.id], db);
    }
    if (target === 'completed') {
      await q(
        `INSERT INTO payouts(vendor_id, fulfillment_id, amount, currency, status, available_on)
         SELECT f.vendor_id, f.id, 0, o.currency, 'pending', $2::date FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.id=$1
         ON CONFLICT (fulfillment_id) DO NOTHING`,
        [f.id, addDaysIso(today, env.PAYOUT_DELAY_DAYS)],
        db,
      );
    }
    return { f, from, to: target, changed: true };
  });
  if (!res.changed) return res;
  const { f } = res;
  const to = res.to as FulfillmentStatus;

  // Money movements after commit (idempotent keys).
  if (to === 'cancelled' && f.status !== 'pending_payment') {
    const { rental, deposit } = await fulfillmentRefundable(f.id);
    if (rental + deposit > 0)
      await processRefund({ orderId: f.order_id, fulfillmentId: f.id, amount: rental + deposit, depositPortion: deposit, reason: ch.note || 'Order cancelled', idempotencyKey: `cancel-${f.id}`, actor: ch.actor, actorUserId: ch.actorUserId });
  }
  if (to === 'completed') {
    const open = await one<any>(`SELECT 1 FROM disputes WHERE fulfillment_id=$1 AND status IN ('open','under_review')`, [f.id]);
    const { deposit } = await fulfillmentRefundable(f.id);
    if (!open && deposit > 0)
      await processRefund({ orderId: f.order_id, fulfillmentId: f.id, amount: deposit, depositPortion: deposit, reason: 'Security deposit returned', idempotencyKey: `deposit-${f.id}`, actor: 'system' });
  }

  if (CUSTOMER_VISIBLE.includes(to)) {
    const content = {
      subject: `Order ${f.number}: ${FULFILLMENT_LABELS[to]}`,
      heading: FULFILLMENT_LABELS[to],
      paragraphs: [statusMessage(to)],
      cta: { label: 'View rental', url: appLink(`/rentals/${f.order_id}`) },
    };
    if (f.user_id)
      await notify({ userId: f.user_id, kind: `order_${to}`, title: `${f.number}: ${FULFILLMENT_LABELS[to]}`, body: statusMessage(to), link: `/rentals/${f.order_id}`, dedupeKey: `status:${f.id}:${to}`, email: { category: 'orders', template: 'order_status', content } });
    else await emailTo(f.customer_email, 'order_status', content, `status:${f.id}:${to}`);
  }
  await audit('fulfillment.status', 'fulfillment', f.id, { from: res.from, to, actor: ch.actor }, { actorId: ch.actorUserId ?? null, role: ch.actor });
  return res;
}

function statusMessage(s: FulfillmentStatus): string {
  switch (s) {
    case 'confirmed':
      return 'The vendor confirmed your rental.';
    case 'out_for_delivery':
      return 'Your items are on their way to your accommodation.';
    case 'delivered':
    case 'active':
      return 'Your items were delivered. Enjoy your stay!';
    case 'awaiting_collection':
      return 'Your rental period has ended. The vendor will collect the items as arranged.';
    case 'returned':
      return 'The vendor collected your items. Thank you!';
    case 'completed':
      return 'Your rental is complete. Any refundable deposit is being returned.';
    case 'cancelled':
      return 'This rental was cancelled. Any amount paid for it is being refunded.';
    default:
      return '';
  }
}

/** Vendor reports damaged or missing items: opens a dispute and holds the deposit. */
export async function reportIssue(input: { fulfillmentId: string; vendorId: string; userId: string; kind: 'damage' | 'missing_item'; description: string }) {
  const f = await one<any>('SELECT * FROM fulfillments WHERE id=$1 AND vendor_id=$2', [input.fulfillmentId, input.vendorId]);
  if (!f) throw notFound('Order');
  const ticket = await one<any>(
    `INSERT INTO support_tickets(user_id, vendor_id, order_id, kind, subject) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [input.userId, input.vendorId, f.order_id, input.kind, input.kind === 'damage' ? 'Damaged item reported' : 'Missing item reported'],
  );
  await q(`INSERT INTO support_messages(ticket_id, author_user_id, author_role, body) VALUES ($1,$2,'vendor',$3)`, [ticket.id, input.userId, input.description]);
  const d = await one<any>(
    `INSERT INTO disputes(order_id, fulfillment_id, opened_by, opened_by_role, kind, description, support_ticket_id) VALUES ($1,$2,$3,'vendor',$4,$5,$6) RETURNING *`,
    [f.order_id, f.id, input.userId, input.kind, input.description, ticket.id],
  );
  if (canTransition(f.status, 'disputed', 'vendor'))
    await updateOrderStatus({ fulfillmentId: f.id, to: 'disputed', actor: 'vendor', vendorId: input.vendorId, actorUserId: input.userId, note: `${input.kind === 'damage' ? 'Damage' : 'Missing item'} reported` });
  return d;
}
