/**
 * Money is always an integer number of minor units (cents for EUR).
 * Never use floating point amounts in calculations.
 */
export type Minor = number;

export function assertMinor(n: number, label = 'amount'): asserts n is Minor {
  if (!Number.isInteger(n) || n < 0) throw new Error(`${label} must be a non-negative integer of minor units`);
}

/** Rounds half up a ratio of integers: a * num / den. */
export function mulDivRound(a: number, num: number, den: number): number {
  return Math.floor((a * num + Math.floor(den / 2)) / den);
}

/** basis points: 10000 = 100% */
export function applyBps(amount: Minor, bps: number): Minor {
  return mulDivRound(amount, bps, 10000);
}

/** Tax contained in a tax-inclusive amount (EU VAT style). */
export function inclusiveTax(amount: Minor, rateBps: number): Minor {
  if (rateBps <= 0) return 0;
  return mulDivRound(amount, rateBps, 10000 + rateBps);
}

const CURRENCY_DIGITS: Record<string, number> = { JPY: 0, KRW: 0, HUF: 2, ISK: 0 };
export function currencyDigits(currency: string): number {
  return CURRENCY_DIGITS[currency.toUpperCase()] ?? 2;
}

export function formatMoney(amount: Minor, currency = 'EUR', locale = 'en-IE'): string {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 10 ** digits);
}

/** Parses a user-entered major amount ("12.5") into minor units. */
export function toMinor(major: string | number, currency = 'EUR'): Minor {
  const digits = currencyDigits(currency);
  const s = String(major).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('Invalid amount');
  const [whole, frac = ''] = s.split('.');
  const f = (frac + '0'.repeat(digits)).slice(0, digits);
  return Number(whole) * 10 ** digits + (digits ? Number(f) : 0);
}
