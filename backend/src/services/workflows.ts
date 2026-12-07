import { addDaysIso, todayInZone } from '@roomsir/validation';
import { q } from '../db';
import { registerJob } from '../lib/jobs';
import { sendEmail } from '../lib/email';
import { postDiscord } from '../lib/discord';
import { notify, notifyVendorTeam, emailTo, appLink } from '../lib/notify';
import { releaseExpiredReservations } from './availability';
import { expireOrder } from './checkout';
import { tx } from '../db';
import { updateOrderStatus } from './orders';
import { releaseDuePayouts } from './payouts';
import { recordEvent } from './analytics';

let registered = false;
export function registerWorkflows() {
  if (registered) return;
  registered = true;

  registerJob('email', async (p) => sendEmail(p.to, p.template, p.content));
  registerJob('discord', async (p) => postDiscord(p.channel, p.content));

  registerJob('tick.release_reservations', async () => {
    await releaseExpiredReservations();
  });

  // Unpaid checkouts past their hold: expire the order and free its inventory.
  registerJob('tick.expire_orders', async () => {
    const rows = await q<any>(`SELECT id, user_id FROM orders WHERE payment_status='pending' AND expires_at < now() - interval '2 minutes' LIMIT 100`);
    for (const r of rows) {
      const expired = await tx((db) => expireOrder(db, r.id, 'Checkout not completed in time'));
      if (expired) await recordEvent('checkout_abandoned', { orderId: r.id }, r.user_id);
    }
  });

  // Date-driven lifecycle transitions, evaluated in each area's time zone.
  registerJob('tick.lifecycle', async () => {
    const rows = await q<any>(
      `SELECT f.id, f.status, f.start_date, f.end_date, f.returned_at, a.timezone FROM fulfillments f JOIN orders o ON o.id=f.order_id
         JOIN service_areas a ON a.id=o.service_area_id
        WHERE f.status IN ('awaiting_vendor_confirmation','delivered','active','returned')`,
    );
    for (const f of rows) {
      const today = todayInZone(f.timezone);
      try {
        if (f.status === 'awaiting_vendor_confirmation' && today >= f.start_date)
          await updateOrderStatus({ fulfillmentId: f.id, to: 'cancelled', actor: 'system', note: 'Vendor did not confirm before the rental start date' });
        else if (f.status === 'delivered' && today >= f.start_date) await updateOrderStatus({ fulfillmentId: f.id, to: 'active', actor: 'system' });
        else if ((f.status === 'active' || f.status === 'delivered') && today >= f.end_date) await updateOrderStatus({ fulfillmentId: f.id, to: 'awaiting_collection', actor: 'system' });
        else if (f.status === 'returned' && f.returned_at && Date.now() - new Date(f.returned_at).getTime() > 48 * 3600_000)
          await updateOrderStatus({ fulfillmentId: f.id, to: 'completed', actor: 'system', note: 'Automatically completed 48h after return' });
      } catch (e) {
        console.error('[lifecycle]', f.id, e);
      }
    }
  });

  // rentalReminderEmail + vendor reminders. Dedupe keys make each reminder fire once.
  registerJob('tick.reminders', async () => {
    const rows = await q<any>(
      `SELECT f.*, o.user_id, o.number, o.customer_email, o.id AS oid, a.timezone FROM fulfillments f JOIN orders o ON o.id=f.order_id
         JOIN service_areas a ON a.id=o.service_area_id
        WHERE f.status IN ('confirmed','preparing','out_for_delivery','delivered','active','awaiting_collection') AND f.end_date >= (now() - interval '30 days')::date`,
    );
    for (const f of rows) {
      const today = todayInZone(f.timezone);
      const tomorrow = addDaysIso(today, 1);
      const customer = async (key: string, title: string, body: string) => {
        const content = { subject: `${title} — ${f.number}`, heading: title, paragraphs: [body], cta: { label: 'View rental', url: appLink(`/rentals/${f.oid}`) } };
        if (f.user_id) await notify({ userId: f.user_id, kind: 'reminder', title, body, link: `/rentals/${f.oid}`, dedupeKey: `${key}:${f.id}`, email: { category: 'reminders', template: 'rental_reminder', content } });
        else await emailTo(f.customer_email, 'rental_reminder', content, `${key}:${f.id}`);
      };
      if (f.start_date === tomorrow && ['confirmed', 'preparing'].includes(f.status)) {
        await customer('reminder.upcoming', 'Your rental starts tomorrow', 'Your items will be delivered to your accommodation tomorrow.');
        await notifyVendorTeam(f.vendor_id, { kind: 'delivery_reminder', title: `Delivery tomorrow: ${f.number}`, body: 'Prepare the items for delivery.', link: '/vendor/orders', dedupeKey: `reminder.delivery:${f.id}` });
      }
      if (f.status === 'confirmed' && f.start_date === today)
        await notifyVendorTeam(f.vendor_id, { kind: 'delivery_reminder', title: `Delivery due today: ${f.number}`, body: 'This order has not been marked as out for delivery.', link: '/vendor/orders', dedupeKey: `reminder.delivery_today:${f.id}` });
      if (f.end_date === tomorrow && ['delivered', 'active'].includes(f.status))
        await customer('reminder.expiry', 'Your rental ends tomorrow', 'Want to keep it longer? You can request an extension from your rental page.');
      if (f.end_date === today && ['active', 'awaiting_collection', 'delivered'].includes(f.status)) {
        await customer('reminder.collection', 'Collection today', 'Please have the items ready for collection as arranged with the vendor.');
        await notifyVendorTeam(f.vendor_id, { kind: 'collection_reminder', title: `Collection today: ${f.number}`, body: 'Collect the rented items and confirm the return.', link: '/vendor/orders', dedupeKey: `reminder.collection_v:${f.id}` });
      }
      if (f.end_date < today && ['active', 'awaiting_collection', 'delivered'].includes(f.status)) {
        await notifyVendorTeam(f.vendor_id, { kind: 'overdue', title: `Overdue return: ${f.number}`, body: `The rental ended on ${f.end_date} and has not been marked as returned.`, link: '/vendor/orders', dedupeKey: `overdue:${f.id}:${today}` });
        await customer(`overdue:${today}`, 'Your rental is overdue', `The rental ended on ${f.end_date}. Please contact the vendor or Roomsir support to arrange the return.`);
      }
    }
  });

  registerJob('tick.payouts', async () => {
    await releaseDuePayouts();
  });
}
