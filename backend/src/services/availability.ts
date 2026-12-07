import { validateRentalRange, quoteLine, type PricingConfig } from '@roomsir/validation';
import { one, q, type Db, pool } from '../db';
import { conflict, notFound } from '../lib/http';

export interface BookableProduct {
  id: string;
  vendor_id: string;
  name: string;
  slug: string;
  status: string;
  vendor_status: string;
  currency: string;
  daily_price: number;
  first_day_price: number | null;
  additional_day_price: number | null;
  weekly_price: number | null;
  monthly_price: number | null;
  quantity_discounts: { minQuantity: number; percentBps: number }[];
  deposit_amount: number;
  delivery_fee: number;
  total_quantity: number;
  min_rental_days: number;
  max_rental_days: number;
  lead_days: number;
  requires_vendor_confirmation: boolean;
  image: string | null;
}

export const pricingOf = (p: BookableProduct): PricingConfig => ({
  currency: p.currency,
  dailyPrice: p.daily_price,
  firstDayPrice: p.first_day_price,
  additionalDayPrice: p.additional_day_price,
  weeklyPrice: p.weekly_price,
  monthlyPrice: p.monthly_price,
  quantityDiscounts: p.quantity_discounts,
  depositAmount: p.deposit_amount,
  deliveryFee: p.delivery_fee,
});

export async function loadBookable(productId: string, db: Db = pool, lock = false): Promise<BookableProduct | null> {
  if (lock) await q('SELECT id FROM products WHERE id=$1 FOR UPDATE', [productId], db);
  return one<BookableProduct>(
    `SELECT p.*, v.status AS vendor_status,
       (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) AS image
       FROM products p JOIN vendor_profiles v ON v.id = p.vendor_id WHERE p.id = $1`,
    [productId],
    db,
  );
}

/** Units in use per day (reservations still holding + blocks) for a product over a range. */
export async function dailyUsage(productId: string, start: string, end: string, db: Db = pool, excludeReservationIds: string[] = []) {
  return q<{ date: string; reserved: number; blocked: number }>(
    `SELECT d::date::text AS date,
        (SELECT coalesce(sum(r.quantity),0)::int FROM inventory_reservations r
          WHERE r.product_id = $1 AND d::date BETWEEN r.start_date AND r.end_date
            AND (r.status = 'confirmed' OR (r.status = 'hold' AND r.expires_at > now()))
            AND NOT (r.id = ANY($4::uuid[]))) AS reserved,
        (SELECT coalesce(sum(b.quantity),0)::int FROM inventory_blocks b
          WHERE b.product_id = $1 AND d::date BETWEEN b.start_date AND b.end_date) AS blocked
       FROM generate_series($2::date, $3::date, interval '1 day') d ORDER BY d`,
    [productId, start, end, excludeReservationIds],
    db,
  );
}

export async function availableQuantity(productId: string, total: number, start: string, end: string, db: Db = pool, exclude: string[] = []) {
  const usage = await dailyUsage(productId, start, end, db, exclude);
  return Math.max(0, Math.min(...usage.map((u) => total - u.reserved - u.blocked)));
}

export async function areaInfo(serviceAreaId: string, db: Db = pool) {
  return one<any>(
    `SELECT a.*, c.tax_rate_bps, c.currency AS country_currency FROM service_areas a JOIN countries c ON c.code=a.country_code WHERE a.id=$1 AND a.is_active`,
    [serviceAreaId],
    db,
  );
}

export async function productServesArea(productId: string, serviceAreaId: string, db: Db = pool) {
  return Boolean(await one('SELECT 1 FROM product_service_areas WHERE product_id=$1 AND service_area_id=$2', [productId, serviceAreaId], db));
}

export interface AvailabilityCheck {
  productId: string;
  quantity: number;
  startDate: string;
  endDate: string;
  serviceAreaId: string;
}

export type AvailabilityResult =
  | { ok: true; available: number; days: number; product: BookableProduct; area: any }
  | { ok: false; code: string; message: string; available?: number };

/** validateRentalAvailability: every rule a booking must satisfy, evaluated server-side. */
export async function validateRentalAvailability(input: AvailabilityCheck, db: Db = pool, opts: { lock?: boolean; exclude?: string[] } = {}): Promise<AvailabilityResult> {
  const product = await loadBookable(input.productId, db, opts.lock);
  if (!product) return { ok: false, code: 'not_found', message: 'This product no longer exists.' };
  if (product.status !== 'active' || product.vendor_status !== 'approved')
    return { ok: false, code: 'unavailable', message: 'This product is not currently available for rent.' };
  const area = await areaInfo(input.serviceAreaId, db);
  if (!area) return { ok: false, code: 'area_unsupported', message: 'Roomsir does not deliver to this location yet.' };
  if (!(await productServesArea(product.id, area.id, db)))
    return { ok: false, code: 'area_unsupported', message: `This product is not delivered in ${area.name}.` };
  const range = validateRentalRange(input.startDate, input.endDate, {
    minDays: product.min_rental_days,
    maxDays: product.max_rental_days,
    leadDays: product.lead_days,
    timeZone: area.timezone,
  });
  if (!range.ok) return { ok: false, code: range.error, message: range.message };
  const available = await availableQuantity(product.id, product.total_quantity, input.startDate, input.endDate, db, opts.exclude);
  if (available < input.quantity) {
    return {
      ok: false,
      code: 'insufficient_inventory',
      message: available === 0 ? 'Not available for the selected dates.' : `Only ${available} available for the selected dates.`,
      available,
    };
  }
  return { ok: true, available, days: range.days, product, area };
}

/**
 * reserveInventory — must run inside a transaction. Locks the product row so
 * concurrent reservations for the same product are serialized; the
 * availability check and the insert are therefore atomic.
 */
export async function reserveInventory(
  db: Db,
  input: AvailabilityCheck & { status: 'hold' | 'confirmed'; expiresAt: Date | null; orderId?: string | null },
) {
  const check = await validateRentalAvailability(input, db, { lock: true });
  if (!check.ok) throw conflict(check.code, check.message, { productId: input.productId, available: check.available });
  const r = await one<{ id: string }>(
    `INSERT INTO inventory_reservations(product_id, quantity, start_date, end_date, status, expires_at, order_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [input.productId, input.quantity, input.startDate, input.endDate, input.status, input.expiresAt, input.orderId ?? null],
    db,
  );
  return { reservationId: r!.id, check };
}

/** Extra units for an extension: only the added date range needs to be free. */
export async function reserveExtension(db: Db, productId: string, quantity: number, start: string, end: string, expiresAt: Date, orderId: string) {
  await q('SELECT id FROM products WHERE id=$1 FOR UPDATE', [productId], db);
  const p = await loadBookable(productId, db);
  if (!p) throw notFound('Product');
  const available = await availableQuantity(productId, p.total_quantity, start, end, db);
  if (available < quantity) throw conflict('insufficient_inventory', 'This item is booked by someone else for the requested extension dates.');
  const r = await one<{ id: string }>(
    `INSERT INTO inventory_reservations(product_id, quantity, start_date, end_date, status, expires_at, order_id) VALUES ($1,$2,$3,$4,'hold',$5,$6) RETURNING id`,
    [productId, quantity, start, end, expiresAt, orderId],
    db,
  );
  return r!.id;
}

/** releaseExpiredReservations — expired holds stop counting immediately (see dailyUsage); this marks them released. */
export async function releaseExpiredReservations(db: Db = pool): Promise<number> {
  const rows = await q(`UPDATE inventory_reservations SET status='released' WHERE status='hold' AND expires_at <= now() RETURNING id`, [], db);
  return rows.length;
}

export async function availabilityCalendar(productId: string, start: string, end: string) {
  const p = await one<any>('SELECT total_quantity FROM products WHERE id=$1', [productId]);
  if (!p) throw notFound('Product');
  const usage = await dailyUsage(productId, start, end);
  return usage.map((u) => ({ date: u.date, available: Math.max(0, p.total_quantity - u.reserved - u.blocked) }));
}

export function previewQuote(p: BookableProduct, days: number, quantity: number) {
  return quoteLine(pricingOf(p), days, quantity);
}
