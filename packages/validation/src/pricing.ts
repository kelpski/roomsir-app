import { applyBps, inclusiveTax, type Minor } from './money';

/**
 * Rental pricing engine. Used by the backend as the source of truth and by the
 * frontend for previews only. All amounts are integer minor units.
 *
 * Unit rental price for N days is the cheapest of the plans the vendor enabled:
 *  - tiered:  firstDay + additionalDay × (N − 1)   (falls back to daily × N)
 *  - weekly:  ⌊N/7⌋ × weekly + remaining days at the additional-day rate
 *  - monthly: ⌊N/30⌋ × monthly + remaining days via weekly/tiered rates
 * Line total = unit price × quantity − quantity discount (best matching tier).
 */
export interface PricingConfig {
  currency: string;
  dailyPrice: Minor;
  firstDayPrice?: Minor | null;
  additionalDayPrice?: Minor | null;
  weeklyPrice?: Minor | null;
  monthlyPrice?: Minor | null;
  /** e.g. [{ minQuantity: 3, percentBps: 1000 }] = 10% off from 3 units */
  quantityDiscounts?: { minQuantity: number; percentBps: number }[] | null;
  depositAmount?: Minor | null;
  deliveryFee?: Minor | null;
}

export type PricePlan = 'tiered' | 'daily' | 'weekly' | 'monthly';

function additionalRate(p: PricingConfig): Minor {
  return p.additionalDayPrice ?? p.dailyPrice;
}

function tiered(p: PricingConfig, days: number): Minor {
  if (days <= 0) return 0;
  if (p.firstDayPrice != null) return p.firstDayPrice + additionalRate(p) * (days - 1);
  return p.dailyPrice * days;
}

function remainderAfterBlocks(p: PricingConfig, days: number): Minor {
  // Remaining days after at least one week/month block are billed at the additional-day rate.
  return additionalRate(p) * days;
}

export function unitRentalPrice(p: PricingConfig, days: number): { amount: Minor; plan: PricePlan } {
  if (!Number.isInteger(days) || days < 1) throw new Error('days must be a positive integer');
  let best: { amount: Minor; plan: PricePlan } = { amount: tiered(p, days), plan: p.firstDayPrice != null ? 'tiered' : 'daily' };
  const consider = (amount: Minor, plan: PricePlan) => {
    if (amount < best.amount) best = { amount, plan };
  };
  if (p.weeklyPrice != null && p.weeklyPrice > 0 && days >= 7) {
    const w = Math.floor(days / 7);
    consider(w * p.weeklyPrice + remainderAfterBlocks(p, days % 7), 'weekly');
  }
  if (p.monthlyPrice != null && p.monthlyPrice > 0 && days >= 30) {
    const m = Math.floor(days / 30);
    const r = days % 30;
    let rest = remainderAfterBlocks(p, r);
    if (p.weeklyPrice != null && p.weeklyPrice > 0 && r >= 7) {
      rest = Math.min(rest, Math.floor(r / 7) * p.weeklyPrice + remainderAfterBlocks(p, r % 7));
    }
    consider(m * p.monthlyPrice + rest, 'monthly');
  }
  return best;
}

/** Starting price shown on cards: the 1-day price. */
export function startingPrice(p: PricingConfig): Minor {
  return p.firstDayPrice ?? p.dailyPrice;
}

export function quantityDiscountBps(p: PricingConfig, quantity: number): number {
  let bps = 0;
  for (const t of p.quantityDiscounts ?? []) {
    if (quantity >= t.minQuantity && t.percentBps > bps) bps = t.percentBps;
  }
  return Math.min(bps, 9000);
}

export interface LineQuote {
  days: number;
  quantity: number;
  plan: PricePlan;
  unitPrice: Minor; // rental price for one unit for the whole period
  rentalGross: Minor; // unitPrice × quantity
  quantityDiscount: Minor;
  rentalNet: Minor; // rentalGross − quantityDiscount
  deposit: Minor; // refundable, depositAmount × quantity
  deliveryFee: Minor; // per-unit config; charged once per vendor group, see quoteOrder
}

export function quoteLine(p: PricingConfig, days: number, quantity: number): LineQuote {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error('quantity must be a positive integer');
  const { amount, plan } = unitRentalPrice(p, days);
  const rentalGross = amount * quantity;
  const quantityDiscount = applyBps(rentalGross, quantityDiscountBps(p, quantity));
  return {
    days,
    quantity,
    plan,
    unitPrice: amount,
    rentalGross,
    quantityDiscount,
    rentalNet: rentalGross - quantityDiscount,
    deposit: (p.depositAmount ?? 0) * quantity,
    deliveryFee: p.deliveryFee ?? 0,
  };
}

export interface PromoRule {
  code: string;
  kind: 'percent' | 'fixed';
  /** percent in bps for kind=percent, minor units for kind=fixed */
  value: number;
  minSubtotal?: Minor | null;
  maxDiscount?: Minor | null;
}

export interface OrderLineInput {
  key: string;
  vendorId: string;
  pricing: PricingConfig;
  days: number;
  quantity: number;
}

export interface VendorGroupQuote {
  vendorId: string;
  rentalNet: Minor;
  deliveryFee: Minor;
  deposit: Minor;
  promoShare: Minor; // platform-funded promo allocated to this vendor's items
  commissionBps: number;
  commission: Minor;
  vendorEarnings: Minor; // rentalNet + deliveryFee − commission (deposits are held, not earned)
  tax: Minor; // tax contained in (rentalNet − promoShare + deliveryFee)
}

export interface OrderQuote {
  currency: string;
  lines: (LineQuote & { key: string; vendorId: string })[];
  vendors: VendorGroupQuote[];
  rentalSubtotal: Minor; // sum of line rentalGross
  quantityDiscounts: Minor;
  deliveryFees: Minor;
  promoCode: string | null;
  promoDiscount: Minor;
  deposits: Minor;
  tax: Minor; // informational: VAT included in the prices
  total: Minor; // amount charged = rentalSubtotal − quantityDiscounts − promo + delivery + deposits
  platformRevenue: Minor; // commissions − promo (platform funds promotions)
}

export interface QuoteOptions {
  promo?: PromoRule | null;
  commissionBpsByVendor?: Record<string, number>;
  defaultCommissionBps?: number;
  taxRateBps?: number;
}

export type PromoError = 'promo_min_subtotal';

export function promoDiscount(promo: PromoRule, eligible: Minor): Minor {
  if (promo.minSubtotal != null && eligible < promo.minSubtotal) return 0;
  let d = promo.kind === 'percent' ? applyBps(eligible, Math.min(promo.value, 10000)) : promo.value;
  if (promo.maxDiscount != null) d = Math.min(d, promo.maxDiscount);
  return Math.max(0, Math.min(d, eligible));
}

export function quoteOrder(lines: OrderLineInput[], opts: QuoteOptions = {}): OrderQuote {
  if (lines.length === 0) throw new Error('No items');
  const currency = lines[0].pricing.currency;
  if (lines.some((l) => l.pricing.currency !== currency)) throw new Error('All items in one order must use the same currency');

  const qLines = lines.map((l) => ({ ...quoteLine(l.pricing, l.days, l.quantity), key: l.key, vendorId: l.vendorId }));
  const vendorIds = [...new Set(qLines.map((l) => l.vendorId))];
  const rentalNetTotal = qLines.reduce((s, l) => s + l.rentalNet, 0);
  const promo = opts.promo ? promoDiscount(opts.promo, rentalNetTotal) : 0;

  // Allocate promo across vendors proportionally (largest remainder to the last group).
  let allocated = 0;
  const vendors: VendorGroupQuote[] = vendorIds.map((vendorId, i) => {
    const vl = qLines.filter((l) => l.vendorId === vendorId);
    const rentalNet = vl.reduce((s, l) => s + l.rentalNet, 0);
    const deliveryFee = Math.max(0, ...vl.map((l) => l.deliveryFee)); // one delivery per vendor
    const deposit = vl.reduce((s, l) => s + l.deposit, 0);
    const promoShare =
      i === vendorIds.length - 1 ? promo - allocated : rentalNetTotal ? Math.floor((promo * rentalNet) / rentalNetTotal) : 0;
    allocated += promoShare;
    const commissionBps = opts.commissionBpsByVendor?.[vendorId] ?? opts.defaultCommissionBps ?? 1500;
    const commission = applyBps(rentalNet, commissionBps);
    return {
      vendorId,
      rentalNet,
      deliveryFee,
      deposit,
      promoShare,
      commissionBps,
      commission,
      vendorEarnings: rentalNet + deliveryFee - commission,
      tax: inclusiveTax(rentalNet - promoShare + deliveryFee, opts.taxRateBps ?? 0),
    };
  });

  const rentalSubtotal = qLines.reduce((s, l) => s + l.rentalGross, 0);
  const quantityDiscounts = qLines.reduce((s, l) => s + l.quantityDiscount, 0);
  const deliveryFees = vendors.reduce((s, v) => s + v.deliveryFee, 0);
  const deposits = vendors.reduce((s, v) => s + v.deposit, 0);
  const commissions = vendors.reduce((s, v) => s + v.commission, 0);
  return {
    currency,
    lines: qLines,
    vendors,
    rentalSubtotal,
    quantityDiscounts,
    deliveryFees,
    promoCode: promo > 0 && opts.promo ? opts.promo.code : null,
    promoDiscount: promo,
    deposits,
    tax: vendors.reduce((s, v) => s + v.tax, 0),
    total: rentalSubtotal - quantityDiscounts - promo + deliveryFees + deposits,
    platformRevenue: commissions - promo,
  };
}
