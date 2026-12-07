import { Hono } from 'hono';
import { z } from 'zod';
import { isIsoDate, rentalDays, startingPrice, validateRentalRange, isoDate } from '@roomsir/validation';
import { env } from '../env';
import { one, q } from '../db';
import { badRequest, notFound, parse } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { availabilityCalendar, validateRentalAvailability, previewQuote, areaInfo } from '../services/availability';
import { areaForPoint } from '../services/geo';
import { recordEvent } from '../services/analytics';

export const catalog = new Hono();

const AVAILABLE_SQL = (s: string, e: string) => `(SELECT p.total_quantity - coalesce(max(x.u),0) FROM (
  SELECT (SELECT coalesce(sum(r.quantity),0) FROM inventory_reservations r WHERE r.product_id=p.id AND d::date BETWEEN r.start_date AND r.end_date
           AND (r.status='confirmed' OR (r.status='hold' AND r.expires_at > now())))
       + (SELECT coalesce(sum(b.quantity),0) FROM inventory_blocks b WHERE b.product_id=p.id AND d::date BETWEEN b.start_date AND b.end_date) AS u
    FROM generate_series(${s}::date, ${e}::date, interval '1 day') d) x)`;

export const CARD_SELECT = `p.id, p.slug, p.name, p.currency, p.daily_price, p.first_day_price, p.additional_day_price, p.weekly_price, p.monthly_price,
  p.quantity_discounts, p.deposit_amount, p.delivery_fee, p.rating_avg, p.rating_count, p.booking_count, p.tags, p.condition, p.total_quantity,
  p.min_rental_days, p.max_rental_days, p.lead_days, p.created_at, p.is_featured, v.name AS vendor_name, v.slug AS vendor_slug,
  (SELECT json_build_object('url', i.url, 'srcset', i.srcset, 'alt', i.alt) FROM product_images i WHERE i.product_id=p.id ORDER BY i.sort_order LIMIT 1) AS image`;

export function cardDto(r: any) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    image: r.image ?? null,
    currency: r.currency,
    startingPrice: startingPrice({ currency: r.currency, dailyPrice: r.daily_price, firstDayPrice: r.first_day_price }),
    dailyPrice: r.daily_price,
    additionalDayPrice: r.additional_day_price,
    deliveryFee: r.delivery_fee,
    deposit: r.deposit_amount,
    ratingAvg: r.rating_avg,
    ratingCount: r.rating_count,
    tags: r.tags,
    condition: r.condition,
    vendorName: r.vendor_name,
    vendorSlug: r.vendor_slug,
    minRentalDays: r.min_rental_days,
    maxRentalDays: r.max_rental_days,
    pricing: {
      currency: r.currency,
      dailyPrice: r.daily_price,
      firstDayPrice: r.first_day_price,
      additionalDayPrice: r.additional_day_price,
      weeklyPrice: r.weekly_price,
      monthlyPrice: r.monthly_price,
      quantityDiscounts: r.quantity_discounts,
      depositAmount: r.deposit_amount,
      deliveryFee: r.delivery_fee,
    },
    available: r.available ?? null,
    atSelectedHotel: r.at_hotel ?? null,
  };
}

const PUBLIC = `p.status='active' AND v.status='approved'`;

catalog.get('/config', async (c) =>
  c.json({
    paymentsMode: env.PAYMENTS_MODE,
    defaultCurrency: 'EUR',
    defaultLocale: 'en',
    termsVersion: env.TERMS_VERSION,
  }),
);

catalog.get('/categories', async (c) => {
  const rows = await q<any>(
    `SELECT c.*, (SELECT count(*)::int FROM product_categories pc JOIN products p ON p.id=pc.product_id JOIN vendor_profiles v ON v.id=p.vendor_id
                   WHERE pc.category_id=c.id AND ${PUBLIC}) AS product_count
       FROM categories c WHERE c.is_active ORDER BY c.sort_order, c.name`,
  );
  return c.json({
    categories: rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name, description: r.description, imageUrl: r.image_url, icon: r.icon, parentId: r.parent_id, productCount: r.product_count })),
  });
});

catalog.get('/service-areas', async (c) => {
  const rows = await q<any>(`SELECT a.*, c.name AS country_name FROM service_areas a JOIN countries c ON c.code=a.country_code WHERE a.is_active ORDER BY c.name, a.name`);
  return c.json({ areas: rows.map(areaDto) });
});

export function areaDto(a: any) {
  return { id: a.id, name: a.name, slug: a.slug, countryCode: a.country_code, countryName: a.country_name, timezone: a.timezone, lat: a.center_lat, lng: a.center_lng, radiusKm: Number(a.radius_km), imageUrl: a.image_url };
}
export function hotelDto(h: any) {
  return { id: h.id, name: h.name, slug: h.slug, kind: h.kind, address: h.address, lat: h.lat, lng: h.lng, isPartner: h.is_partner, imageUrl: h.image_url, description: h.description, serviceAreaId: h.service_area_id, serviceAreaName: h.area_name ?? null };
}

catalog.get('/hotels', async (c) => {
  const area = c.req.query('area');
  const partner = c.req.query('partner') === 'true';
  const rows = await q<any>(
    `SELECT h.*, a.name AS area_name FROM hotels h JOIN service_areas a ON a.id=h.service_area_id
      WHERE h.is_active AND ($1::uuid IS NULL OR h.service_area_id=$1) AND (NOT $2 OR h.is_partner) ORDER BY h.is_partner DESC, h.name LIMIT 100`,
    [area || null, partner],
  );
  return c.json({ hotels: rows.map(hotelDto) });
});

/**
 * googlePlaces — location search. Roomsir's own areas/hotels are always
 * searched; Google Places results are added when GOOGLE_PLACES_API_KEY is set.
 */
catalog.get('/places/search', rateLimit('places', 120, 60_000), async (c) => {
  const text = (c.req.query('q') ?? '').trim();
  if (text.length < 2) return c.json({ results: [], googleEnabled: Boolean(env.GOOGLE_PLACES_API_KEY) });
  const like = `%${text.replace(/[%_]/g, '')}%`;
  const areas = await q<any>(`SELECT a.*, c.name AS country_name FROM service_areas a JOIN countries c ON c.code=a.country_code WHERE a.is_active AND (a.name ILIKE $1 OR c.name ILIKE $1) LIMIT 6`, [like]);
  const hotels = await q<any>(`SELECT h.*, a.name AS area_name FROM hotels h JOIN service_areas a ON a.id=h.service_area_id WHERE h.is_active AND (h.name ILIKE $1 OR h.address ILIKE $1) ORDER BY h.is_partner DESC LIMIT 8`, [like]);
  const results: any[] = [
    ...areas.map((a) => ({ type: 'area', id: a.id, title: a.name, subtitle: a.country_name, serviceAreaId: a.id, covered: true })),
    ...hotels.map((h) => ({ type: 'hotel', id: h.id, title: h.name, subtitle: `${h.address}`, serviceAreaId: h.service_area_id, hotelId: h.id, isPartner: h.is_partner, kind: h.kind, covered: true })),
  ];
  if (env.GOOGLE_PLACES_API_KEY) {
    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY },
      body: JSON.stringify({ input: text, languageCode: 'en', sessionToken: c.req.query('session') || undefined }),
    });
    if (res.ok) {
      const data: any = await res.json();
      for (const s of data.suggestions ?? []) {
        const p = s.placePrediction;
        if (!p) continue;
        results.push({ type: 'place', id: p.placeId, title: p.structuredFormat?.mainText?.text ?? p.text?.text, subtitle: p.structuredFormat?.secondaryText?.text ?? '', placeId: p.placeId, covered: null });
      }
    }
  }
  return c.json({ results, googleEnabled: Boolean(env.GOOGLE_PLACES_API_KEY) });
});

/** Resolves a Google place to coordinates and checks real delivery coverage. */
catalog.get('/places/:placeId', rateLimit('places', 120, 60_000), async (c) => {
  if (!env.GOOGLE_PLACES_API_KEY) throw badRequest('not_configured', 'Address search is not configured.');
  const placeId = c.req.param('placeId');
  const known = await one<any>('SELECT h.*, a.name AS area_name FROM hotels h JOIN service_areas a ON a.id=h.service_area_id WHERE h.google_place_id=$1', [placeId]);
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { 'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,types' },
  });
  if (!res.ok) throw badRequest('place_lookup_failed', 'Could not look up this place.');
  const p: any = await res.json();
  const area = await areaForPoint(p.location.latitude, p.location.longitude);
  const lodging = (p.types ?? []).some((t: string) => ['lodging', 'hotel', 'hostel', 'resort_hotel', 'motel', 'bed_and_breakfast', 'guest_house'].includes(t));
  return c.json({
    placeId,
    name: p.displayName?.text,
    address: p.formattedAddress,
    lat: p.location.latitude,
    lng: p.location.longitude,
    isAccommodation: lodging,
    covered: Boolean(area),
    serviceArea: area ? areaDto(area) : null,
    hotel: known ? hotelDto(known) : null,
  });
});

const searchSchema = z.object({
  q: z.string().max(100).optional(),
  category: z.string().max(80).optional(),
  area: z.string().uuid().optional(),
  hotel: z.string().uuid().optional(),
  start: isoDate.optional(),
  end: isoDate.optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  vendor: z.string().max(80).optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  condition: z.string().max(80).optional(),
  freeDelivery: z.enum(['true', 'false']).optional(),
  days: z.coerce.number().int().min(1).max(180).optional(),
  availableOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['recommended', 'price_asc', 'price_desc', 'rating', 'popular', 'newest']).default('recommended'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(24),
  ids: z.string().max(2000).optional(),
  featured: z.enum(['true']).optional(),
  tag: z.string().max(30).optional(),
});

catalog.get('/products', async (c) => {
  const f = parse(searchSchema, c.req.query());
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const where = [PUBLIC];
  const hasDates = f.start && f.end && f.start <= f.end;
  if (f.q) where.push(`(p.search @@ plainto_tsquery('simple', ${p(f.q)}) OR p.name ILIKE ${p(`%${f.q.replace(/[%_]/g, '')}%`)})`);
  if (f.category) where.push(`EXISTS (SELECT 1 FROM product_categories pc JOIN categories cc ON cc.id=pc.category_id WHERE pc.product_id=p.id AND cc.slug=${p(f.category)})`);
  if (f.area) where.push(`EXISTS (SELECT 1 FROM product_service_areas psa WHERE psa.product_id=p.id AND psa.service_area_id=${p(f.area)})`);
  if (f.vendor) where.push(`v.slug=${p(f.vendor)}`);
  if (f.minPrice != null) where.push(`coalesce(p.first_day_price, p.daily_price) >= ${p(f.minPrice)}`);
  if (f.maxPrice != null) where.push(`coalesce(p.first_day_price, p.daily_price) <= ${p(f.maxPrice)}`);
  if (f.minRating) where.push(`p.rating_avg >= ${p(f.minRating)}`);
  if (f.condition) where.push(`p.condition = ANY(${p(f.condition.split(','))})`);
  if (f.freeDelivery === 'true') where.push('p.delivery_fee = 0');
  if (f.featured) where.push('p.is_featured');
  if (f.tag) where.push(`${p(f.tag)} = ANY(p.tags)`);
  if (f.ids) where.push(`p.id = ANY(${p(f.ids.split(',').filter((x) => /^[0-9a-f-]{36}$/i.test(x)))}::uuid[])`);
  const days = hasDates ? rentalDays(f.start!, f.end!) : f.days;
  if (days) where.push(`p.min_rental_days <= ${p(days)} AND p.max_rental_days >= ${p(days)}`);
  const availableExpr = hasDates ? AVAILABLE_SQL(p(f.start), p(f.end)) : 'NULL::int';
  const hotelExpr = f.hotel ? `EXISTS (SELECT 1 FROM product_hotels ph WHERE ph.product_id=p.id AND ph.hotel_id=${p(f.hotel)})` : 'NULL::boolean';
  const inner = `SELECT ${CARD_SELECT}, ${availableExpr} AS available, ${hotelExpr} AS at_hotel FROM products p JOIN vendor_profiles v ON v.id=p.vendor_id WHERE ${where.join(' AND ')}`;
  const outerWhere = hasDates && f.availableOnly !== 'false' ? 'WHERE t.available > 0' : '';
  const order = {
    recommended: `${f.hotel ? 't.at_hotel DESC,' : ''} ${hasDates ? '(t.available > 0) DESC,' : ''} t.is_featured DESC, (t.rating_count > 0) DESC, t.rating_avg DESC NULLS LAST, t.booking_count DESC, t.created_at DESC`,
    price_asc: 'coalesce(t.first_day_price, t.daily_price) ASC, t.created_at DESC',
    price_desc: 'coalesce(t.first_day_price, t.daily_price) DESC, t.created_at DESC',
    rating: 't.rating_avg DESC NULLS LAST, t.rating_count DESC',
    popular: 't.booking_count DESC, t.created_at DESC',
    newest: 't.created_at DESC',
  }[f.sort];
  const offset = (f.page - 1) * f.pageSize;
  const rows = await q<any>(
    `SELECT t.*, count(*) OVER() AS total_count FROM (${inner}) t ${outerWhere} ORDER BY ${order}, t.id LIMIT ${f.pageSize} OFFSET ${offset}`,
    params,
  );
  const total = rows[0]?.total_count ?? (offset ? (await one<any>(`SELECT count(*)::int n FROM (${inner}) t ${outerWhere}`, params))?.n : 0);
  if (f.q && f.page === 1) await recordEvent('product_search', { query: f.q, resultCount: Number(total), serviceAreaId: f.area }, c.get('user')?.id ?? null).catch(() => {});
  return c.json({ products: rows.map(cardDto), total: Number(total), page: f.page, pageSize: f.pageSize, hasMore: offset + rows.length < Number(total) });
});

catalog.get('/products/:slug', async (c) => {
  const slug = c.req.param('slug');
  const r = await one<any>(
    `SELECT p.*, v.name AS vendor_name, v.slug AS vendor_slug, v.logo_url AS vendor_logo, v.description AS vendor_description,
        v.delivery_conditions, v.collection_arrangements, v.created_at AS vendor_since, v.status AS vendor_status
       FROM products p JOIN vendor_profiles v ON v.id=p.vendor_id WHERE (p.slug=$1 OR p.id::text=$1)`,
    [slug],
  );
  const user = c.get('user');
  const isMember = user && r ? Boolean(await one('SELECT 1 FROM vendor_members WHERE vendor_id=$1 AND user_id=$2', [r.vendor_id, user.id])) : false;
  if (!r || ((r.status !== 'active' || r.vendor_status !== 'approved') && !isMember && !user?.roles.includes('admin'))) throw notFound('Product');
  const [images, categories, areas, hotels, vendorStats] = await Promise.all([
    q<any>('SELECT id, url, srcset, alt FROM product_images WHERE product_id=$1 ORDER BY sort_order', [r.id]),
    q<any>('SELECT c.id, c.slug, c.name FROM product_categories pc JOIN categories c ON c.id=pc.category_id WHERE pc.product_id=$1', [r.id]),
    q<any>('SELECT a.id, a.name, a.slug, a.timezone FROM product_service_areas x JOIN service_areas a ON a.id=x.service_area_id WHERE x.product_id=$1', [r.id]),
    q<any>('SELECT h.id, h.name, h.is_partner FROM product_hotels x JOIN hotels h ON h.id=x.hotel_id WHERE x.product_id=$1', [r.id]),
    one<any>(`SELECT round(avg(rating)::numeric,2) AS avg, count(*)::int AS n FROM reviews WHERE vendor_id=$1 AND status='approved'`, [r.vendor_id]),
  ]);
  if (r.status === 'active') {
    await q('UPDATE products SET view_count = view_count + 1 WHERE id=$1', [r.id]);
  }
  const country = areas[0] ? await one<any>('SELECT co.rental_conditions FROM service_areas a JOIN countries co ON co.code=a.country_code WHERE a.id=$1', [areas[0].id]) : null;
  return c.json({
    product: {
      ...cardDto({ ...r, image: images[0] ?? null }),
      status: r.status,
      description: r.description,
      specifications: r.specifications,
      firstDayPrice: r.first_day_price,
      weeklyPrice: r.weekly_price,
      monthlyPrice: r.monthly_price,
      quantityDiscounts: r.quantity_discounts,
      totalQuantity: r.total_quantity,
      maxRentalDays: r.max_rental_days,
      leadDays: r.lead_days,
      rentalConditions: r.rental_conditions,
      countryRentalConditions: country?.rental_conditions ?? null,
      returnInstructions: r.return_instructions,
      requiresVendorConfirmation: r.requires_vendor_confirmation,
      images,
      categories,
      serviceAreas: areas,
      hotels: hotels.map((h) => ({ id: h.id, name: h.name, isPartner: h.is_partner })),
      vendor: {
        id: r.vendor_id,
        name: r.vendor_name,
        slug: r.vendor_slug,
        logoUrl: r.vendor_logo,
        description: r.vendor_description,
        deliveryConditions: r.delivery_conditions,
        collectionArrangements: r.collection_arrangements,
        since: r.vendor_since,
        ratingAvg: vendorStats?.n ? Number(vendorStats.avg) : null,
        ratingCount: vendorStats?.n ?? 0,
      },
    },
  });
});

catalog.get('/products/:id/availability', async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) throw badRequest('invalid_range', 'Invalid date range');
  if (rentalDays(from, to) > 120) throw badRequest('invalid_range', 'Range too long');
  return c.json({ days: await availabilityCalendar(c.req.param('id'), from, to) });
});

/** Live validation + price for the booking panel. Server computes; client only displays. */
catalog.post('/products/:id/quote', rateLimit('quote', 240, 60_000), async (c) => {
  const input = parse(
    z.object({ quantity: z.number().int().min(1).max(50), startDate: isoDate, endDate: isoDate, serviceAreaId: z.string().uuid() }),
    await c.req.json().catch(() => ({})),
  );
  const check = await validateRentalAvailability({ productId: c.req.param('id'), ...input });
  if (!check.ok) return c.json({ ok: false, code: check.code, message: check.message, available: check.available ?? null });
  const line = previewQuote(check.product, check.days, input.quantity);
  return c.json({ ok: true, available: check.available, days: check.days, line, total: line.rentalNet + line.deposit + line.deliveryFee });
});

catalog.get('/products/:id/related', async (c) => {
  const rows = await q<any>(
    `SELECT ${CARD_SELECT} FROM products p JOIN vendor_profiles v ON v.id=p.vendor_id
      WHERE ${PUBLIC} AND p.id <> $1 AND EXISTS (SELECT 1 FROM product_categories a JOIN product_categories b ON a.category_id=b.category_id WHERE a.product_id=$1 AND b.product_id=p.id)
      ORDER BY p.rating_avg DESC NULLS LAST, p.booking_count DESC, p.created_at DESC LIMIT 8`,
    [c.req.param('id')],
  );
  return c.json({ products: rows.map(cardDto) });
});

catalog.get('/products/:id/reviews', async (c) => {
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const rows = await q<any>(
    `SELECT r.id, r.rating, r.title, r.body, r.author_name, r.created_at, r.image_file_ids,
       (SELECT array_agg(f.path) FROM files f WHERE f.id = ANY(r.image_file_ids)) AS images
       FROM reviews r WHERE r.product_id=$1 AND r.status='approved' ORDER BY r.created_at DESC LIMIT 10 OFFSET $2`,
    [c.req.param('id'), (page - 1) * 10],
  );
  const stats = await one<any>(
    `SELECT count(*)::int n, round(avg(rating)::numeric,2) avg, json_object_agg(rating, cnt) dist FROM (SELECT rating, count(*)::int cnt FROM reviews WHERE product_id=$1 AND status='approved' GROUP BY rating) s`,
    [c.req.param('id')],
  );
  return c.json({
    reviews: rows.map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body, authorName: r.author_name, createdAt: r.created_at, verifiedRental: true, images: (r.images ?? []).map((p: string) => `/uploads/${p}`) })),
    total: stats?.n ?? 0,
    average: stats?.n ? Number(stats.avg) : null,
    distribution: stats?.dist ?? {},
  });
});

/** Home feed. Every section is built from real data and omitted when empty. */
catalog.get('/home', async (c) => {
  const area = c.req.query('area') || null;
  const hotel = c.req.query('hotel') || null;
  const start = isIsoDate(c.req.query('start')) ? c.req.query('start')! : null;
  const end = isIsoDate(c.req.query('end')) ? c.req.query('end')! : null;
  const user = c.get('user');
  const base = `FROM products p JOIN vendor_profiles v ON v.id=p.vendor_id WHERE ${PUBLIC} ${area ? `AND EXISTS (SELECT 1 FROM product_service_areas psa WHERE psa.product_id=p.id AND psa.service_area_id=$1)` : 'AND $1::uuid IS NULL'}`;
  const avail = start && end && start <= end ? `, ${AVAILABLE_SQL('$2', '$3')} AS available` : ', NULL::int AS available, $2::date AS _s, $3::date AS _e';
  const run = (extra: string, order: string, limit = 12, extraParams: unknown[] = []) =>
    q<any>(`SELECT ${CARD_SELECT} ${avail} ${base} ${extra} ORDER BY ${order} LIMIT ${limit}`, [area, start, end, ...extraParams]).then((r) => r.map(cardDto));

  const sections: any[] = [];
  if (hotel) {
    const h = await one<any>('SELECT * FROM hotels WHERE id=$1', [hotel]);
    const items = await run('AND EXISTS (SELECT 1 FROM product_hotels ph WHERE ph.product_id=p.id AND ph.hotel_id=$4)', 'p.is_featured DESC, p.booking_count DESC, p.created_at DESC', 12, [hotel]);
    if (h && items.length) sections.push({ key: 'hotel', title: h.is_partner ? `Available at ${h.name}` : `Linked to ${h.name}`, subtitle: h.is_partner ? 'Roomsir partner property — stocked on site or by its partner vendors' : null, products: items });
  }
  const featured = await run('AND p.is_featured', 'p.created_at DESC');
  if (featured.length) sections.push({ key: 'featured', title: 'Featured', products: featured });
  const popular = await run('AND p.booking_count > 0', 'p.booking_count DESC');
  if (popular.length >= 3) sections.push({ key: 'popular', title: 'Popular rentals', subtitle: 'Most booked on Roomsir', products: popular });
  if (area) {
    const near = await run('', 'p.rating_avg DESC NULLS LAST, p.created_at DESC');
    const a = await areaInfo(area);
    if (near.length) sections.push({ key: 'near', title: `Delivered in ${a?.name ?? 'your area'}`, products: near });
  }
  if (user) {
    const rec = await run(
      `AND EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id=p.id AND pc.category_id IN (
         SELECT pc2.category_id FROM favorites f JOIN product_categories pc2 ON pc2.product_id=f.product_id WHERE f.user_id=$4
         UNION SELECT pc3.category_id FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN product_categories pc3 ON pc3.product_id=oi.product_id WHERE o.user_id=$4))
       AND NOT EXISTS (SELECT 1 FROM favorites f2 WHERE f2.user_id=$4 AND f2.product_id=p.id)`,
      'p.rating_avg DESC NULLS LAST, p.booking_count DESC',
      12,
      [user.id],
    );
    if (rec.length) sections.push({ key: 'recommended', title: 'Recommended for you', subtitle: 'Based on your favourites and past rentals', products: rec });
  }
  const collections = await q<any>(
    `SELECT * FROM collections WHERE is_active AND (starts_on IS NULL OR starts_on <= current_date) AND (ends_on IS NULL OR ends_on >= current_date)
       AND (service_area_id IS NULL OR service_area_id = $1) ORDER BY sort_order LIMIT 3`,
    [area],
  );
  for (const col of collections) {
    const items = await run('AND EXISTS (SELECT 1 FROM collection_products cp WHERE cp.product_id=p.id AND cp.collection_id=$4)', 'p.created_at DESC', 12, [col.id]);
    if (items.length) sections.push({ key: `collection:${col.slug}`, title: col.title, subtitle: col.description, products: items });
  }
  const newest = await run('', 'p.created_at DESC');
  if (newest.length) sections.push({ key: 'new', title: 'Recently added', products: newest });

  const partnerHotels = await q<any>(`SELECT h.*, a.name AS area_name FROM hotels h JOIN service_areas a ON a.id=h.service_area_id WHERE h.is_partner AND h.is_active AND ($1::uuid IS NULL OR h.service_area_id=$1) ORDER BY h.name LIMIT 8`, [area]);
  const campaigns = await q<any>(
    `SELECT * FROM campaigns WHERE is_active AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at >= now()) AND (service_area_id IS NULL OR service_area_id=$1) LIMIT 2`,
    [area],
  );
  return c.json({
    sections,
    partnerHotels: partnerHotels.map(hotelDto),
    campaigns: campaigns.map((x) => ({ id: x.id, title: x.title, body: x.body, ctaLabel: x.cta_label, ctaLink: x.cta_link, imageUrl: x.image_url })),
  });
});

catalog.get('/vendors/:slug', async (c) => {
  const v = await one<any>(`SELECT id, name, slug, description, logo_url, created_at FROM vendor_profiles WHERE slug=$1 AND status='approved'`, [c.req.param('slug')]);
  if (!v) throw notFound('Vendor');
  const stats = await one<any>(`SELECT round(avg(rating)::numeric,2) avg, count(*)::int n FROM reviews WHERE vendor_id=$1 AND status='approved'`, [v.id]);
  return c.json({ vendor: { id: v.id, name: v.name, slug: v.slug, description: v.description, logoUrl: v.logo_url, since: v.created_at, ratingAvg: stats.n ? Number(stats.avg) : null, ratingCount: stats.n } });
});

// Validate a range on its own (used by date pickers before a product is chosen)
catalog.post('/rental-range/validate', async (c) => {
  const { startDate, endDate, serviceAreaId } = await c.req.json().catch(() => ({}));
  const area = serviceAreaId ? await areaInfo(serviceAreaId) : null;
  return c.json(validateRentalRange(startDate, endDate, { timeZone: area?.timezone ?? 'UTC' }));
});
