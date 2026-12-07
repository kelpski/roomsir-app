import { quoteOrder, rentalDays, type OrderLineInput, type PromoRule } from '@roomsir/validation';
import { env } from '../env';
import { one, type Db, pool } from '../db';
import { pricingOf, type BookableProduct } from './availability';

export interface PromoValidation {
  ok: boolean;
  message?: string;
  rule?: PromoRule & { id: string };
}

export async function validatePromo(code: string | null | undefined, ctx: { userId?: string | null; currency: string; eligibleSubtotal: number }, db: Db = pool): Promise<PromoValidation | null> {
  if (!code) return null;
  const d = await one<any>('SELECT * FROM discount_codes WHERE code = $1', [code.trim()], db);
  const now = new Date();
  if (!d || !d.is_active) return { ok: false, message: 'This promo code is not valid.' };
  if (d.starts_at && new Date(d.starts_at) > now) return { ok: false, message: 'This promo code is not active yet.' };
  if (d.ends_at && new Date(d.ends_at) < now) return { ok: false, message: 'This promo code has expired.' };
  if (d.max_redemptions != null && d.redemptions_count >= d.max_redemptions) return { ok: false, message: 'This promo code has been fully redeemed.' };
  if (d.kind === 'fixed' && d.currency !== ctx.currency) return { ok: false, message: 'This promo code cannot be used with this currency.' };
  if (d.min_subtotal != null && ctx.eligibleSubtotal < d.min_subtotal) return { ok: false, message: 'Your order does not meet the minimum for this promo code.' };
  if (d.per_user_limit != null && ctx.userId) {
    const used = await one<any>(`SELECT count(*)::int n FROM orders WHERE user_id=$1 AND promo_code=$2 AND payment_status IN ('paid','partially_refunded')`, [ctx.userId, d.code], db);
    if (used.n >= d.per_user_limit) return { ok: false, message: 'You have already used this promo code.' };
  }
  return { ok: true, rule: { id: d.id, code: d.code, kind: d.kind, value: d.value, minSubtotal: d.min_subtotal, maxDiscount: d.max_discount } };
}

export interface PricedLine {
  key: string;
  product: BookableProduct;
  quantity: number;
  startDate: string;
  endDate: string;
}

/** calculateRentalPrice — authoritative order pricing (commission, tax, promo, deposits). */
export async function calculateRentalPrice(
  lines: PricedLine[],
  opts: { promoCode?: string | null; userId?: string | null; taxRateBps: number },
  db: Db = pool,
) {
  const inputs: OrderLineInput[] = lines.map((l) => ({
    key: l.key,
    vendorId: l.product.vendor_id,
    pricing: pricingOf(l.product),
    days: rentalDays(l.startDate, l.endDate),
    quantity: l.quantity,
  }));
  const vendorIds = [...new Set(lines.map((l) => l.product.vendor_id))];
  const commissionBpsByVendor: Record<string, number> = {};
  for (const id of vendorIds) {
    const v = await one<any>('SELECT commission_bps FROM vendor_profiles WHERE id=$1', [id], db);
    commissionBpsByVendor[id] = v?.commission_bps ?? env.DEFAULT_COMMISSION_BPS;
  }
  const baseline = quoteOrder(inputs, { commissionBpsByVendor, taxRateBps: opts.taxRateBps });
  const promo = await validatePromo(opts.promoCode, { userId: opts.userId, currency: baseline.currency, eligibleSubtotal: baseline.rentalSubtotal - baseline.quantityDiscounts }, db);
  const quote = promo?.ok ? quoteOrder(inputs, { commissionBpsByVendor, taxRateBps: opts.taxRateBps, promo: promo.rule }) : baseline;
  return { quote, promo };
}
