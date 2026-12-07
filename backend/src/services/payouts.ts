import { todayInZone } from '@roomsir/validation';
import { one, q } from '../db';
import { stripe } from '../lib/stripe';
import { audit } from '../lib/audit';
import { notifyVendorTeam } from '../lib/notify';

/** Vendor share after customer refunds (proportional to what the customer paid for the fulfillment). */
export function payoutAmount(f: { vendor_earnings: number; rental_net: number; promo_share: number; delivery_fee: number; refunded_amount: number }) {
  const customerPaid = f.rental_net - f.promo_share + f.delivery_fee;
  if (customerPaid <= 0) return 0;
  const lost = Math.round((f.vendor_earnings * Math.min(f.refunded_amount, customerPaid)) / customerPaid);
  return Math.max(0, f.vendor_earnings - lost);
}

/**
 * Releases due payouts. Charge model: separate charges and transfers — the
 * platform charges the customer, then transfers each vendor's earnings with
 * transfer_group = order id once the rental is completed (+ delay).
 */
export async function releaseDuePayouts() {
  const due = await q<any>(
    `SELECT p.*, f.vendor_earnings, f.rental_net, f.promo_share, f.delivery_fee, f.refunded_amount, f.order_id,
            v.stripe_account_id, v.stripe_payouts_enabled, o.stripe_payment_intent_id, o.payment_provider
       FROM payouts p JOIN fulfillments f ON f.id=p.fulfillment_id JOIN vendor_profiles v ON v.id=p.vendor_id JOIN orders o ON o.id=f.order_id
      WHERE p.status='pending' AND p.available_on <= $1::date
        AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.fulfillment_id=f.id AND d.status IN ('open','under_review'))
      LIMIT 50`,
    [todayInZone('UTC')],
  );
  for (const p of due) {
    const amount = payoutAmount(p);
    if (amount === 0) {
      await q(`UPDATE payouts SET status='cancelled', amount=0 WHERE id=$1`, [p.id]);
      continue;
    }
    if (p.payment_provider === 'dev') {
      // Development mode: record a simulated transfer so finance views are testable.
      await q(`UPDATE payouts SET status='paid', amount=$2, stripe_transfer_id=$3, paid_at=now() WHERE id=$1 AND status='pending'`, [p.id, amount, `dev_tr_${p.id}`]);
      continue;
    }
    const s = stripe();
    if (!s || !p.stripe_account_id || !p.stripe_payouts_enabled) {
      await q(`UPDATE payouts SET amount=$2, failure_reason='Vendor Stripe account not ready' WHERE id=$1`, [p.id, amount]);
      continue;
    }
    try {
      const pi = await s.paymentIntents.retrieve(p.stripe_payment_intent_id);
      const transfer = await s.transfers.create(
        { amount, currency: p.currency.toLowerCase(), destination: p.stripe_account_id, transfer_group: p.order_id, source_transaction: typeof pi.latest_charge === 'string' ? pi.latest_charge : undefined, metadata: { payout_id: p.id, fulfillment_id: p.fulfillment_id } },
        { idempotencyKey: `payout-${p.id}` },
      );
      await q(`UPDATE payouts SET status='paid', amount=$2, stripe_transfer_id=$3, paid_at=now(), failure_reason=NULL WHERE id=$1`, [p.id, amount, transfer.id]);
      await notifyVendorTeam(p.vendor_id, { kind: 'payout', title: 'Payout sent', body: `A transfer for a completed rental was sent to your Stripe account.`, link: '/vendor/finances', dedupeKey: `payout:${p.id}` });
      await audit('payout.paid', 'payout', p.id, { amount, transfer: transfer.id }, { role: 'system' });
    } catch (e: any) {
      await q(`UPDATE payouts SET failure_reason=$2 WHERE id=$1`, [p.id, String(e?.message ?? e).slice(0, 500)]);
    }
  }
  return due.length;
}

export async function vendorFinancialSummary(vendorId: string, from: string, to: string) {
  return one<any>(
    `SELECT
       coalesce(sum(f.rental_net + f.delivery_fee),0)::bigint AS gross,
       coalesce(sum(f.commission),0)::bigint AS commission,
       coalesce(sum(f.refunded_amount),0)::bigint AS refunds,
       coalesce(sum(f.vendor_earnings),0)::bigint AS earnings
     FROM fulfillments f JOIN orders o ON o.id=f.order_id
     WHERE f.vendor_id=$1 AND o.payment_status <> 'pending' AND o.payment_status <> 'expired' AND o.paid_at IS NOT NULL
       AND f.status <> 'cancelled' AND o.paid_at::date BETWEEN $2 AND $3`,
    [vendorId, from, to],
  );
}
