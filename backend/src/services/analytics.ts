import { q, type Db, pool } from '../db';

export const ANALYTICS_EVENTS = [
  'marketplace_visit',
  'product_search',
  'category_view',
  'product_view',
  'favorite_added',
  'cart_added',
  'checkout_started',
  'checkout_abandoned',
  'booking_completed',
  'repeat_booking',
  'vendor_application',
  'vendor_product_published',
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

const ALLOWED_PROPS = new Set(['productId', 'categoryId', 'categorySlug', 'query', 'serviceAreaId', 'orderId', 'total', 'currency', 'items', 'vendorId', 'resultCount', 'path']);

/** recordAnalyticsEvent — keeps only whitelisted, non-personal properties. */
export async function recordEvent(name: AnalyticsEventName, props: Record<string, unknown>, userId: string | null, db: Db = pool, anonId: string | null = null) {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props ?? {})) {
    if (!ALLOWED_PROPS.has(k)) continue;
    clean[k] = typeof v === 'string' ? v.slice(0, 120) : typeof v === 'number' || typeof v === 'boolean' ? v : null;
  }
  await q('INSERT INTO analytics_events(name, user_id, anon_id, props) VALUES ($1,$2,$3,$4)', [name, userId, anonId, JSON.stringify(clean)], db);
}
