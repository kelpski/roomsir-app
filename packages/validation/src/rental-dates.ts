/**
 * Roomsir rental-day policy (shared by frontend and backend — see docs/rental-policy.md)
 *
 *  - Rental dates are local calendar dates (YYYY-MM-DD) in the time zone of the
 *    service area where the product is delivered.
 *  - Both the start date and the end date are rental days (inclusive).
 *    10 Jun → 12 Jun is a 3-day rental. A same-day rental (start = end) is 1 day.
 *  - Delivery happens on the start date; collection happens on the end date.
 *  - A unit is reserved for every date from start to end inclusive, so a booking
 *    ending 12 Jun conflicts with another starting 12 Jun for the same unit.
 *  - The start date may not be before "today" in the service area's time zone,
 *    and may not be more than MAX_BOOKING_HORIZON_DAYS in the future.
 */
export const MAX_BOOKING_HORIZON_DAYS = 365;
export const ABSOLUTE_MAX_RENTAL_DAYS = 180;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function toUtcDays(s: string): number {
  return Math.floor(Date.parse(`${s}T00:00:00Z`) / 86_400_000);
}

export function addDaysIso(s: string, n: number): string {
  return new Date((toUtcDays(s) + n) * 86_400_000).toISOString().slice(0, 10);
}

export function diffDaysIso(a: string, b: string): number {
  return toUtcDays(a) - toUtcDays(b);
}

/** Number of billable rental days (inclusive of both ends). */
export function rentalDays(start: string, end: string): number {
  return diffDaysIso(end, start) + 1;
}

/** Every reserved date of a rental, inclusive. */
export function eachRentalDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDaysIso(d, 1)) out.push(d);
  return out;
}

/** Today's local date in an IANA time zone. */
export function todayInZone(timeZone = 'UTC', now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export type RentalRangeError =
  | 'invalid_date'
  | 'end_before_start'
  | 'start_in_past'
  | 'beyond_horizon'
  | 'below_min_days'
  | 'above_max_days';

export interface RentalRangeRules {
  minDays?: number | null;
  maxDays?: number | null;
  timeZone?: string;
  /** days of notice the vendor needs before the start date (0 = same day) */
  leadDays?: number | null;
}

export function validateRentalRange(
  start: string,
  end: string,
  rules: RentalRangeRules = {},
  now: Date = new Date(),
): { ok: true; days: number } | { ok: false; error: RentalRangeError; message: string } {
  if (!isIsoDate(start) || !isIsoDate(end)) return { ok: false, error: 'invalid_date', message: 'Choose valid rental dates.' };
  if (end < start) return { ok: false, error: 'end_before_start', message: 'The end date must be on or after the start date.' };
  const today = todayInZone(rules.timeZone ?? 'UTC', now);
  const earliest = addDaysIso(today, Math.max(0, rules.leadDays ?? 0));
  if (start < earliest) {
    return {
      ok: false,
      error: 'start_in_past',
      message: start < today ? 'The start date is in the past.' : `This item needs ${rules.leadDays} day(s) notice before delivery.`,
    };
  }
  if (diffDaysIso(start, today) > MAX_BOOKING_HORIZON_DAYS) {
    return { ok: false, error: 'beyond_horizon', message: `Rentals can be booked up to ${MAX_BOOKING_HORIZON_DAYS} days ahead.` };
  }
  const days = rentalDays(start, end);
  const min = Math.max(1, rules.minDays ?? 1);
  const max = Math.min(ABSOLUTE_MAX_RENTAL_DAYS, rules.maxDays ?? ABSOLUTE_MAX_RENTAL_DAYS);
  if (days < min) return { ok: false, error: 'below_min_days', message: `Minimum rental is ${min} day${min === 1 ? '' : 's'}.` };
  if (days > max) return { ok: false, error: 'above_max_days', message: `Maximum rental is ${max} days.` };
  return { ok: true, days };
}
