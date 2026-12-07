import type { Context } from 'hono';
import { rentalDays } from '@roomsir/validation';
import { one, q, tx, type Db, pool } from '../db';
import { guestToken } from '../lib/auth';
import { sha256 } from '../lib/crypto';
import { areaInfo, validateRentalAvailability, previewQuote } from './availability';
import { calculateRentalPrice } from './pricing';

export async function findCart(c: Context, create: boolean, db: Db = pool): Promise<{ id: string; promo_code: string | null } | null> {
  const user = c.get('user');
  if (user) {
    const existing = await one<any>('SELECT id, promo_code FROM carts WHERE user_id=$1', [user.id], db);
    if (existing || !create) return existing;
    return one<any>(
      'INSERT INTO carts(user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at=now() RETURNING id, promo_code',
      [user.id],
      db,
    );
  }
  const token = guestToken(c, create);
  if (!token) return null;
  const h = sha256(token);
  const existing = await one<any>('SELECT id, promo_code FROM carts WHERE guest_token_hash=$1', [h], db);
  if (existing || !create) return existing;
  return one<any>(
    'INSERT INTO carts(guest_token_hash) VALUES ($1) ON CONFLICT (guest_token_hash) DO UPDATE SET updated_at=now() RETURNING id, promo_code',
    [h],
    db,
  );
}

/** After sign-in: move a guest cart into the user's cart, stacking identical lines. */
export async function mergeGuestCart(c: Context, userId: string) {
  const token = guestToken(c, false);
  if (!token) return;
  await tx(async (db) => {
    const guest = await one<any>('SELECT id, promo_code FROM carts WHERE guest_token_hash=$1 FOR UPDATE', [sha256(token)], db);
    if (!guest) return;
    const userCart =
      (await one<any>('SELECT id FROM carts WHERE user_id=$1', [userId], db)) ??
      (await one<any>('INSERT INTO carts(user_id, promo_code) VALUES ($1,$2) RETURNING id', [userId, guest.promo_code], db));
    await q(
      `INSERT INTO cart_items(cart_id, product_id, quantity, start_date, end_date, service_area_id, hotel_id, price_snapshot)
       SELECT $1, product_id, quantity, start_date, end_date, service_area_id, hotel_id, price_snapshot FROM cart_items WHERE cart_id=$2
       ON CONFLICT (cart_id, product_id, start_date, end_date, service_area_id, coalesce(hotel_id, '00000000-0000-0000-0000-000000000000'::uuid))
       DO UPDATE SET quantity = LEAST(50, cart_items.quantity + EXCLUDED.quantity)`,
      [userCart.id, guest.id],
      db,
    );
    await q('DELETE FROM carts WHERE id=$1', [guest.id], db);
  });
}

export interface CartIssue {
  code: string;
  message: string;
}

/** Full cart view with live revalidation of availability and prices. */
export async function cartView(c: Context) {
  const cart = await findCart(c, false);
  if (!cart) return emptyCart();
  const rows = await q<any>(
    `SELECT ci.*, p.name, p.slug, p.vendor_id, v.name AS vendor_name, v.slug AS vendor_slug, a.name AS area_name, h.name AS hotel_name,
        (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) AS image
       FROM cart_items ci JOIN products p ON p.id=ci.product_id JOIN vendor_profiles v ON v.id=p.vendor_id
       JOIN service_areas a ON a.id=ci.service_area_id LEFT JOIN hotels h ON h.id=ci.hotel_id
      WHERE ci.cart_id=$1 ORDER BY ci.created_at`,
    [cart.id],
  );
  const items = [];
  const valid: { key: string; product: any; quantity: number; startDate: string; endDate: string }[] = [];
  for (const r of rows) {
    const check = await validateRentalAvailability({ productId: r.product_id, quantity: r.quantity, startDate: r.start_date, endDate: r.end_date, serviceAreaId: r.service_area_id });
    const issues: CartIssue[] = [];
    let line = null;
    if (!check.ok) issues.push({ code: check.code, message: check.message });
    else {
      line = previewQuote(check.product, check.days, r.quantity);
      if (line.rentalNet !== r.price_snapshot) issues.push({ code: 'price_changed', message: 'The price for this item changed since you added it.' });
      valid.push({ key: r.id, product: check.product, quantity: r.quantity, startDate: r.start_date, endDate: r.end_date });
    }
    items.push({
      id: r.id,
      productId: r.product_id,
      productName: r.name,
      productSlug: r.slug,
      image: r.image,
      vendorId: r.vendor_id,
      vendorName: r.vendor_name,
      vendorSlug: r.vendor_slug,
      quantity: r.quantity,
      startDate: r.start_date,
      endDate: r.end_date,
      days: rentalDays(r.start_date, r.end_date),
      serviceAreaId: r.service_area_id,
      serviceAreaName: r.area_name,
      hotelId: r.hotel_id,
      hotelName: r.hotel_name,
      available: check.ok ? check.available : (check.available ?? 0),
      line,
      issues,
    });
  }
  let quote = null;
  let promoMessage: string | null = null;
  const areaIds = [...new Set(rows.map((r) => r.service_area_id))];
  if (valid.length) {
    const area = await areaInfo(rows.find((r) => r.id === valid[0].key)!.service_area_id);
    try {
      const priced = await calculateRentalPrice(valid, { promoCode: cart.promo_code, userId: c.get('user')?.id, taxRateBps: area?.tax_rate_bps ?? 0 });
      quote = priced.quote;
      if (priced.promo && !priced.promo.ok) promoMessage = priced.promo.message ?? null;
    } catch (e: any) {
      promoMessage = null;
      items.forEach((i) => i.issues.push({ code: 'mixed_currency', message: e.message }));
    }
  }
  const checkoutBlockers: string[] = [];
  if (items.some((i) => i.issues.length)) checkoutBlockers.push('Resolve the highlighted items before checkout.');
  if (areaIds.length > 1) checkoutBlockers.push('All items in one order must be delivered to the same city. Remove or update items for other cities.');
  return {
    id: cart.id,
    items,
    promoCode: cart.promo_code,
    promoMessage,
    quote,
    canCheckout: items.length > 0 && checkoutBlockers.length === 0,
    checkoutBlockers,
    count: items.reduce((s, i) => s + i.quantity, 0),
  };
}

function emptyCart() {
  return { id: null, items: [], promoCode: null, promoMessage: null, quote: null, canCheckout: false, checkoutBlockers: [], count: 0 };
}
