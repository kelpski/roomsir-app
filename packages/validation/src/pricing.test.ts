import { describe, expect, it } from 'vitest';
import { quoteLine, quoteOrder, unitRentalPrice, promoDiscount, type PricingConfig } from './pricing';
import { rentalDays, validateRentalRange, todayInZone, addDaysIso } from './rental-dates';
import { canTransition } from './status';
import { toMinor, inclusiveTax } from './money';

const base: PricingConfig = { currency: 'EUR', dailyPrice: 1000 };

describe('rental days policy', () => {
  it('counts inclusive days', () => {
    expect(rentalDays('2027-06-10', '2027-06-12')).toBe(3);
    expect(rentalDays('2027-06-10', '2027-06-10')).toBe(1);
    expect(rentalDays('2027-02-27', '2027-03-02')).toBe(4);
  });
  it('rejects invalid ranges', () => {
    const now = new Date('2027-06-01T12:00:00Z');
    expect(validateRentalRange('2027-06-05', '2027-06-04', {}, now)).toMatchObject({ ok: false, error: 'end_before_start' });
    expect(validateRentalRange('2027-05-30', '2027-06-04', {}, now)).toMatchObject({ ok: false, error: 'start_in_past' });
    expect(validateRentalRange('2027-06-01', '2027-06-01', { leadDays: 1 }, now)).toMatchObject({ ok: false, error: 'start_in_past' });
    expect(validateRentalRange('2027-06-02', '2027-06-02', { minDays: 2 }, now)).toMatchObject({ ok: false, error: 'below_min_days' });
    expect(validateRentalRange('2027-06-02', '2027-06-20', { maxDays: 7 }, now)).toMatchObject({ ok: false, error: 'above_max_days' });
    expect(validateRentalRange('2027-13-02', '2027-06-20', {}, now)).toMatchObject({ ok: false, error: 'invalid_date' });
    expect(validateRentalRange('2027-06-02', '2027-06-04', {}, now)).toEqual({ ok: true, days: 3 });
  });
  it('uses the area time zone for today', () => {
    const now = new Date('2027-06-01T23:30:00Z');
    expect(todayInZone('Europe/Riga', now)).toBe('2027-06-02');
    expect(todayInZone('America/New_York', now)).toBe('2027-06-01');
    expect(addDaysIso('2027-12-31', 1)).toBe('2028-01-01');
  });
});

describe('pricing', () => {
  it('daily fallback', () => {
    expect(unitRentalPrice(base, 3)).toEqual({ amount: 3000, plan: 'daily' });
  });
  it('tiered first day + additional days', () => {
    const p = { ...base, firstDayPrice: 1500, additionalDayPrice: 800 };
    expect(unitRentalPrice(p, 1).amount).toBe(1500);
    expect(unitRentalPrice(p, 4).amount).toBe(1500 + 3 * 800);
  });
  it('weekly and monthly pick the cheapest', () => {
    const p = { ...base, weeklyPrice: 5000, monthlyPrice: 15000 };
    expect(unitRentalPrice(p, 6)).toEqual({ amount: 6000, plan: 'daily' });
    expect(unitRentalPrice(p, 7)).toEqual({ amount: 5000, plan: 'weekly' });
    expect(unitRentalPrice(p, 9)).toEqual({ amount: 7000, plan: 'weekly' });
    expect(unitRentalPrice(p, 31)).toEqual({ amount: 16000, plan: 'monthly' });
  });
  it('multiplies by quantity and applies quantity discounts', () => {
    const p = { ...base, quantityDiscounts: [{ minQuantity: 3, percentBps: 1000 }], depositAmount: 5000 };
    const q = quoteLine(p, 2, 3);
    expect(q.rentalGross).toBe(6000);
    expect(q.quantityDiscount).toBe(600);
    expect(q.rentalNet).toBe(5400);
    expect(q.deposit).toBe(15000);
  });
  it('order quote separates fees, deposits, commission and promo', () => {
    const q = quoteOrder(
      [
        { key: 'a', vendorId: 'v1', pricing: { ...base, deliveryFee: 500, depositAmount: 2000 }, days: 2, quantity: 1 },
        { key: 'b', vendorId: 'v1', pricing: { ...base, deliveryFee: 300 }, days: 2, quantity: 1 },
        { key: 'c', vendorId: 'v2', pricing: { ...base, dailyPrice: 3000, deliveryFee: 0 }, days: 1, quantity: 1 },
      ],
      { promo: { code: 'TEN', kind: 'percent', value: 1000 }, defaultCommissionBps: 1500, taxRateBps: 2100 },
    );
    expect(q.rentalSubtotal).toBe(7000);
    expect(q.deliveryFees).toBe(500); // one delivery per vendor, highest fee
    expect(q.promoDiscount).toBe(700);
    expect(q.vendors.reduce((s, v) => s + v.promoShare, 0)).toBe(700);
    expect(q.deposits).toBe(2000);
    expect(q.total).toBe(7000 - 700 + 500 + 2000);
    const v1 = q.vendors.find((v) => v.vendorId === 'v1')!;
    expect(v1.commission).toBe(600);
    expect(v1.vendorEarnings).toBe(4000 + 500 - 600);
    expect(q.platformRevenue).toBe(600 + 450 - 700);
  });
  it('rejects mixed currencies', () => {
    expect(() =>
      quoteOrder([
        { key: 'a', vendorId: 'v', pricing: base, days: 1, quantity: 1 },
        { key: 'b', vendorId: 'v', pricing: { ...base, currency: 'USD' }, days: 1, quantity: 1 },
      ]),
    ).toThrow();
  });
  it('promo limits', () => {
    expect(promoDiscount({ code: 'X', kind: 'fixed', value: 5000 }, 3000)).toBe(3000);
    expect(promoDiscount({ code: 'X', kind: 'percent', value: 5000, maxDiscount: 1000 }, 10000)).toBe(1000);
    expect(promoDiscount({ code: 'X', kind: 'fixed', value: 500, minSubtotal: 5000 }, 3000)).toBe(0);
  });
  it('money helpers', () => {
    expect(toMinor('12.5')).toBe(1250);
    expect(toMinor('0,99')).toBe(99);
    expect(inclusiveTax(12100, 2100)).toBe(2100);
  });
});

describe('status machine', () => {
  it('enforces actors', () => {
    expect(canTransition('awaiting_vendor_confirmation', 'confirmed', 'vendor')).toBe(true);
    expect(canTransition('awaiting_vendor_confirmation', 'confirmed', 'customer')).toBe(false);
    expect(canTransition('completed', 'pending_payment', 'admin')).toBe(false);
  });
});
