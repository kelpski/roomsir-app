import { Hono } from 'hono';
import { z } from 'zod';
import {
  vendorApplicationSchema, productInputSchema, isIsoDate, todayInZone, addDaysIso, FULFILLMENT_STATUSES, formatMoney, email as emailSchema,
} from '@roomsir/validation';
import { env } from '../env';
import { one, q, tx } from '../db';
import { body, badRequest, conflict, forbidden, notFound, parse } from '../lib/http';
import { requireUser, requireVendor } from '../lib/auth';
import { enqueue } from '../lib/jobs';
import { notify, appLink } from '../lib/notify';
import { audit } from '../lib/audit';
import { updateOrderStatus, reportIssue } from '../services/orders';
import { decideExtension } from '../services/extensions';
import { vendorFinancialSummary, payoutAmount } from '../services/payouts';
import { createVendorOnboardingLink, createVendorDashboardLink } from '../services/connect';
import { dailyUsage } from '../services/availability';
import { recordEvent } from '../services/analytics';
import { orderDto } from './rentals';

export const vendor = new Hono();

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';

async function uniqueSlug(table: 'products' | 'vendor_profiles', base: string) {
  let slug = slugify(base);
  for (let i = 2; await one(`SELECT 1 FROM ${table} WHERE slug=$1`, [slug]); i++) slug = `${slugify(base)}-${i}`;
  return slug;
}

// ───────────────────────── application ─────────────────────────
const applicationDto = async (v: any) => ({
  id: v.id,
  status: v.status,
  companyName: v.name,
  legalName: v.legal_name,
  registrationNumber: v.registration_number,
  vatNumber: v.vat_number,
  businessType: v.business_type,
  countryCode: v.country_code,
  address: v.address,
  contactName: v.contact_name,
  contactEmail: v.contact_email,
  contactPhone: v.contact_phone,
  website: v.website,
  description: v.description,
  deliveryCapabilities: v.delivery_capabilities,
  serviceAreaIds: (await q<any>('SELECT service_area_id FROM vendor_service_areas WHERE vendor_id=$1', [v.id])).map((r) => r.service_area_id),
  categoryIds: (await q<any>('SELECT category_id FROM vendor_categories WHERE vendor_id=$1', [v.id])).map((r) => r.category_id),
  documents: await q<any>(`SELECT f.id, f.mime, f.size_bytes, f.created_at FROM vendor_documents d JOIN files f ON f.id=d.file_id WHERE d.vendor_id=$1`, [v.id]),
  submittedAt: v.submitted_at,
  reviewedAt: v.reviewed_at,
  reviewNote: v.status === 'rejected' || v.status === 'suspended' ? v.review_note : null,
});

async function ownApplication(userId: string) {
  return one<any>(`SELECT v.* FROM vendor_profiles v JOIN vendor_members m ON m.vendor_id=v.id WHERE m.user_id=$1 AND m.role='owner' ORDER BY v.created_at LIMIT 1`, [userId]);
}

vendor.get('/application', async (c) => {
  const u = requireUser(c);
  const v = await ownApplication(u.id);
  return c.json({ application: v ? await applicationDto(v) : null });
});

async function saveApplication(vendorId: string | null, userId: string, a: Partial<z.infer<typeof vendorApplicationSchema>>) {
  return tx(async (db) => {
    let v = vendorId ? await one<any>('SELECT * FROM vendor_profiles WHERE id=$1 FOR UPDATE', [vendorId], db) : null;
    if (v && !['draft', 'rejected'].includes(v.status)) throw conflict('locked', 'This application can no longer be edited.');
    if (!v) {
      v = await one<any>(
        `INSERT INTO vendor_profiles(name, slug, legal_name, created_by) VALUES ($1,$2,$3,$4) RETURNING *`,
        [a.companyName || 'New vendor', await uniqueSlug('vendor_profiles', a.companyName || `vendor-${Date.now()}`), a.legalName || a.companyName || '', userId],
        db,
      );
      await q(`INSERT INTO vendor_members(vendor_id, user_id, role) VALUES ($1,$2,'owner')`, [v.id, userId], db);
    }
    await q(
      `UPDATE vendor_profiles SET name=coalesce($2,name), legal_name=coalesce($3,legal_name), registration_number=$4, vat_number=$5,
         business_type=coalesce($6,business_type), country_code=$7, address=$8, contact_name=$9, contact_email=$10, contact_phone=$11, website=$12,
         description=$13, delivery_capabilities=coalesce($14, delivery_capabilities), status = CASE WHEN status='rejected' THEN 'draft' ELSE status END WHERE id=$1`,
      [
        v.id, a.companyName || null, a.legalName || null, a.registrationNumber ?? null, a.vatNumber ?? null, a.businessType ?? null, a.countryCode?.toUpperCase() || null,
        a.address ?? null, a.contactName ?? null, a.contactEmail ?? null, a.contactPhone ?? null, a.website || null, a.description ?? null, a.deliveryCapabilities ?? null,
      ],
      db,
    );
    if (a.serviceAreaIds) {
      await q('DELETE FROM vendor_service_areas WHERE vendor_id=$1', [v.id], db);
      await q('INSERT INTO vendor_service_areas(vendor_id, service_area_id) SELECT $1, id FROM service_areas WHERE id = ANY($2::uuid[])', [v.id, a.serviceAreaIds], db);
    }
    if (a.categoryIds) {
      await q('DELETE FROM vendor_categories WHERE vendor_id=$1', [v.id], db);
      await q('INSERT INTO vendor_categories(vendor_id, category_id) SELECT $1, id FROM categories WHERE id = ANY($2::uuid[])', [v.id, a.categoryIds], db);
    }
    if (a.documentIds) {
      await q('DELETE FROM vendor_documents WHERE vendor_id=$1', [v.id], db);
      await q(`INSERT INTO vendor_documents(vendor_id, file_id) SELECT $1, id FROM files WHERE id = ANY($2::uuid[]) AND owner_user_id=$3 AND kind='document'`, [v.id, a.documentIds, userId], db);
      await q(`UPDATE files SET vendor_id=$1 WHERE id = ANY($2::uuid[]) AND owner_user_id=$3`, [v.id, a.documentIds, userId], db);
    }
    return one<any>('SELECT * FROM vendor_profiles WHERE id=$1', [v.id], db);
  });
}

vendor.put('/application', async (c) => {
  const u = requireUser(c);
  const draft = await body(c, vendorApplicationSchema.partial());
  const existing = await ownApplication(u.id);
  const v = await saveApplication(existing?.id ?? null, u.id, draft);
  return c.json({ application: await applicationDto(v) });
});

vendor.post('/application/submit', async (c) => {
  const u = requireUser(c);
  const input = await body(c, vendorApplicationSchema);
  if (!input.acceptVendorTerms) throw badRequest('terms', 'Please accept the vendor terms.', { fields: { acceptVendorTerms: 'Required' } });
  if (!u.emailVerified) throw badRequest('email_unverified', 'Please verify your email address before submitting your application.');
  const existing = await ownApplication(u.id);
  const v = await saveApplication(existing?.id ?? null, u.id, input);
  await q(`UPDATE vendor_profiles SET status='pending', submitted_at=now() WHERE id=$1`, [v.id]);
  await q(`INSERT INTO consent_records(user_id, kind, version, granted) VALUES ($1,'vendor_terms',$2,true)`, [u.id, env.TERMS_VERSION]);
  await notify({
    userId: u.id, kind: 'vendor_application', title: 'Vendor application received', body: 'Our team will review your application and get back to you.', link: '/vendor/apply', dedupeKey: `vendor_app_submitted:${v.id}:${Date.now()}`,
    email: { category: 'account', template: 'vendor_application_received', content: { subject: 'We received your Roomsir vendor application', heading: 'Application received', paragraphs: [`Thanks for applying to rent with Roomsir as ${input.companyName}. We review applications in the order they arrive and will email you with the outcome.`], cta: { label: 'View application', url: appLink('/vendor/apply') } } },
  });
  await enqueue('discord', { channel: 'vendors', content: `🏪 New vendor application: ${input.companyName} (${input.countryCode}) — ${input.serviceAreaIds.length} city(ies)` }, { dedupeKey: `discord:vendor_app:${v.id}:${new Date().toISOString().slice(0, 13)}` });
  await recordEvent('vendor_application', { vendorId: v.id }, u.id);
  await audit('vendor.application_submitted', 'vendor', v.id, null, { c, role: 'customer' });
  return c.json({ application: await applicationDto({ ...v, status: 'pending', submitted_at: new Date() }) });
});

// ───────────────────────── invitations (team) ─────────────────────────
vendor.get('/invitations', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>(`SELECT i.id, i.role, v.name FROM vendor_invitations i JOIN vendor_profiles v ON v.id=i.vendor_id WHERE i.email=$1 AND i.accepted_at IS NULL`, [u.email]);
  return c.json({ invitations: rows.map((r) => ({ id: r.id, role: r.role, vendorName: r.name })) });
});
vendor.post('/invitations/:id/accept', async (c) => {
  const u = requireUser(c);
  if (!u.emailVerified) throw badRequest('email_unverified', 'Verify your email address to join a vendor team.');
  const inv = await one<any>(`UPDATE vendor_invitations SET accepted_at=now() WHERE id=$1 AND email=$2 AND accepted_at IS NULL RETURNING *`, [c.req.param('id'), u.email]);
  if (!inv) throw notFound('Invitation');
  await q(`INSERT INTO vendor_members(vendor_id, user_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [inv.vendor_id, u.id, inv.role]);
  await q(`INSERT INTO user_roles(user_id, role) VALUES ($1,'vendor') ON CONFLICT DO NOTHING`, [u.id]);
  return c.json({ ok: true, vendorId: inv.vendor_id });
});

// ───────────────────────── overview ─────────────────────────
function range(c: any) {
  const today = todayInZone('UTC');
  const from = isIsoDate(c.req.query('from')) ? c.req.query('from') : addDaysIso(today, -29);
  const to = isIsoDate(c.req.query('to')) ? c.req.query('to') : today;
  if (to < from) throw badRequest('invalid_range', 'Invalid date range');
  return { from: from as string, to: to as string, today };
}

const PAID = `o.paid_at IS NOT NULL`;

vendor.get('/overview', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const { from, to, today } = range(c);
  const v = await one<any>('SELECT id, name, status, commission_bps, stripe_payouts_enabled, stripe_account_id FROM vendor_profiles WHERE id=$1', [ctx.vendorId]);
  const counts = await one<any>(
    `SELECT
       count(*) FILTER (WHERE f.status='awaiting_vendor_confirmation')::int AS pending,
       count(*) FILTER (WHERE f.status IN ('confirmed','preparing','out_for_delivery'))::int AS upcoming,
       count(*) FILTER (WHERE f.status IN ('delivered','active','awaiting_collection'))::int AS active,
       count(*) FILTER (WHERE f.status IN ('completed','returned') AND f.start_date BETWEEN $2 AND $3)::int AS completed,
       count(*) FILTER (WHERE f.status='disputed')::int AS disputed
     FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.vendor_id=$1 AND ${PAID}`,
    [ctx.vendorId, from, to],
  );
  const fin = await vendorFinancialSummary(ctx.vendorId, from, to);
  const products = await one<any>(`SELECT count(*)::int total, count(*) FILTER (WHERE status='active')::int active FROM products WHERE vendor_id=$1 AND status <> 'archived'`, [ctx.vendorId]);
  const outstanding = await one<any>(
    `SELECT coalesce(sum(f.vendor_earnings),0)::bigint s FROM fulfillments f JOIN orders o ON o.id=f.order_id
      WHERE f.vendor_id=$1 AND ${PAID} AND f.status NOT IN ('cancelled') AND NOT EXISTS (SELECT 1 FROM payouts p WHERE p.fulfillment_id=f.id AND p.status IN ('paid','cancelled'))`,
    [ctx.vendorId],
  );
  // Low inventory: products whose available units today are 0 or 1.
  const alerts = await q<any>(
    `SELECT p.id, p.name, p.total_quantity,
       p.total_quantity - (SELECT coalesce(sum(r.quantity),0) FROM inventory_reservations r WHERE r.product_id=p.id AND $2::date BETWEEN r.start_date AND r.end_date AND (r.status='confirmed' OR (r.status='hold' AND r.expires_at>now())))
                        - (SELECT coalesce(sum(b.quantity),0) FROM inventory_blocks b WHERE b.product_id=p.id AND $2::date BETWEEN b.start_date AND b.end_date) AS available
       FROM products p WHERE p.vendor_id=$1 AND p.status='active'`,
    [ctx.vendorId, today],
  );
  const series = await q<any>(
    `SELECT d::date::text AS date,
        (SELECT count(*)::int FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.vendor_id=$1 AND ${PAID} AND f.status <> 'cancelled' AND o.paid_at::date = d::date) AS bookings,
        (SELECT coalesce(sum(f.rental_net + f.delivery_fee),0)::bigint FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.vendor_id=$1 AND ${PAID} AND f.status <> 'cancelled' AND o.paid_at::date = d::date) AS gross
       FROM generate_series($2::date, $3::date, interval '1 day') d ORDER BY d`,
    [ctx.vendorId, from, to],
  );
  const top = await q<any>(
    `SELECT p.id, p.name, count(oi.id)::int AS rentals, coalesce(sum(oi.rental_net),0)::bigint AS revenue, p.view_count, p.rating_avg, p.rating_count
       FROM products p LEFT JOIN order_items oi ON oi.product_id=p.id AND EXISTS (SELECT 1 FROM orders o JOIN fulfillments f ON f.order_id=o.id WHERE o.id=oi.order_id AND f.id=oi.fulfillment_id AND ${PAID} AND f.status <> 'cancelled' AND o.paid_at::date BETWEEN $2 AND $3)
      WHERE p.vendor_id=$1 AND p.status <> 'archived' GROUP BY p.id ORDER BY revenue DESC, rentals DESC LIMIT 5`,
    [ctx.vendorId, from, to],
  );
  const activity = await q<any>(
    `SELECT e.id, e.to_status, e.kind, e.note, e.created_at, o.number, o.id AS order_id FROM order_events e JOIN fulfillments f ON f.id=e.fulfillment_id JOIN orders o ON o.id=e.order_id
      WHERE f.vendor_id=$1 AND ${PAID} ORDER BY e.created_at DESC LIMIT 10`,
    [ctx.vendorId],
  );
  return c.json({
    vendor: { id: v.id, name: v.name, status: v.status, commissionBps: v.commission_bps, payoutsEnabled: v.stripe_payouts_enabled, stripeConnected: Boolean(v.stripe_account_id), paymentsMode: env.PAYMENTS_MODE },
    range: { from, to },
    currency: 'EUR',
    metrics: {
      gross: fin.gross,
      commission: fin.commission,
      refunds: fin.refunds,
      netEarnings: fin.earnings,
      pending: counts.pending,
      upcoming: counts.upcoming,
      active: counts.active,
      completed: counts.completed,
      disputed: counts.disputed,
      totalProducts: products.total,
      activeProducts: products.active,
      outstandingPayouts: outstanding.s,
    },
    inventoryAlerts: alerts.filter((a) => a.available <= Math.min(1, a.total_quantity - 1) || a.available <= 0).map((a) => ({ productId: a.id, name: a.name, available: Math.max(0, a.available), total: a.total_quantity })),
    series,
    topProducts: top.map((t) => ({ id: t.id, name: t.name, rentals: t.rentals, revenue: t.revenue, views: t.view_count, ratingAvg: t.rating_avg, ratingCount: t.rating_count })),
    activity: activity.map((a) => ({ id: a.id, status: a.to_status, kind: a.kind, note: a.note, at: a.created_at, orderNumber: a.number, orderId: a.order_id })),
  });
});

// ───────────────────────── orders ─────────────────────────
const BUCKETS: Record<string, string[]> = {
  pending: ['awaiting_vendor_confirmation'],
  upcoming: ['confirmed', 'preparing', 'out_for_delivery'],
  active: ['delivered', 'active', 'awaiting_collection', 'disputed'],
  completed: ['returned', 'completed'],
  cancelled: ['cancelled'],
};

vendor.get('/orders', async (c) => {
  const ctx = await requireVendor(c);
  const bucket = c.req.query('bucket') ?? 'all';
  const search = (c.req.query('q') ?? '').trim();
  const status = c.req.query('status');
  const params: unknown[] = [ctx.vendorId];
  let where = `f.vendor_id=$1 AND ${PAID}`;
  if (bucket === 'extensions') where += ` AND EXISTS (SELECT 1 FROM rental_extensions e WHERE e.fulfillment_id=f.id AND e.status='requested')`;
  else if (BUCKETS[bucket]) {
    params.push(BUCKETS[bucket]);
    where += ` AND f.status = ANY($${params.length})`;
  }
  if (status && (FULFILLMENT_STATUSES as readonly string[]).includes(status)) {
    params.push(status);
    where += ` AND f.status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search.replace(/[%_]/g, '')}%`);
    where += ` AND (o.number ILIKE $${params.length} OR o.customer_name ILIKE $${params.length} OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.fulfillment_id=f.id AND oi.product_name ILIKE $${params.length}))`;
  }
  const rows = await q<any>(
    `SELECT f.id, f.status, f.start_date, f.end_date, f.rental_net, f.delivery_fee, f.vendor_earnings, o.id AS order_id, o.number, o.customer_name, o.currency,
        o.accommodation_name, o.delivery_address, o.room_number, a.name AS area_name, o.paid_at,
        (SELECT json_agg(json_build_object('name', oi.product_name, 'quantity', oi.quantity, 'image', oi.product_image)) FROM order_items oi WHERE oi.fulfillment_id=f.id) AS items,
        (SELECT count(*)::int FROM rental_extensions e WHERE e.fulfillment_id=f.id AND e.status='requested') AS pending_extensions
       FROM fulfillments f JOIN orders o ON o.id=f.order_id JOIN service_areas a ON a.id=o.service_area_id
      WHERE ${where} ORDER BY CASE WHEN f.status='awaiting_vendor_confirmation' THEN 0 ELSE 1 END, f.start_date ASC LIMIT 200`,
    params,
  );
  const counts = await q<any>(`SELECT f.status, count(*)::int n FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.vendor_id=$1 AND ${PAID} GROUP BY f.status`, [ctx.vendorId]);
  const cmap = Object.fromEntries(counts.map((r) => [r.status, r.n]));
  const ext = await one<any>(`SELECT count(*)::int n FROM rental_extensions e JOIN fulfillments f ON f.id=e.fulfillment_id WHERE f.vendor_id=$1 AND e.status='requested'`, [ctx.vendorId]);
  return c.json({
    orders: rows.map((r) => ({
      fulfillmentId: r.id, orderId: r.order_id, number: r.number, status: r.status, startDate: r.start_date, endDate: r.end_date, customerName: r.customer_name,
      currency: r.currency, rentalNet: r.rental_net, deliveryFee: r.delivery_fee, vendorEarnings: r.vendor_earnings, accommodation: r.accommodation_name, address: r.delivery_address,
      roomNumber: r.room_number, areaName: r.area_name, items: r.items ?? [], pendingExtensions: r.pending_extensions, paidAt: r.paid_at,
    })),
    counts: Object.fromEntries(Object.entries(BUCKETS).map(([k, ss]) => [k, ss.reduce((s, x) => s + (cmap[x] ?? 0), 0)]).concat([['extensions', ext.n]])),
  });
});

vendor.get('/orders/:orderId', async (c) => {
  const ctx = await requireVendor(c);
  const has = await one('SELECT 1 FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.order_id=$1 AND f.vendor_id=$2 AND o.paid_at IS NOT NULL', [c.req.param('orderId'), ctx.vendorId]);
  if (!has) throw notFound('Order');
  return c.json({ order: await orderDto(c.req.param('orderId'), 'vendor', ctx.vendorId) });
});

vendor.post('/fulfillments/:fid/status', async (c) => {
  const ctx = await requireVendor(c);
  const u = requireUser(c);
  const input = await body(c, z.object({ to: z.enum(FULFILLMENT_STATUSES), note: z.string().trim().max(500).optional() }));
  if (input.to === 'cancelled' && !input.note) throw badRequest('reason_required', 'Please give the customer a reason for rejecting or cancelling.');
  const r = await updateOrderStatus({ fulfillmentId: c.req.param('fid'), to: input.to, actor: 'vendor', vendorId: ctx.vendorId, actorUserId: u.id, note: input.note ?? null });
  return c.json({ ok: true, status: (r as any).to ?? input.to });
});

vendor.post('/fulfillments/:fid/report', async (c) => {
  const ctx = await requireVendor(c);
  const u = requireUser(c);
  const input = await body(c, z.object({ kind: z.enum(['damage', 'missing_item']), description: z.string().trim().min(10).max(3000) }));
  const d = await reportIssue({ fulfillmentId: c.req.param('fid'), vendorId: ctx.vendorId, userId: u.id, ...input });
  return c.json({ disputeId: d.id }, 201);
});

vendor.post('/fulfillments/:fid/assistance', async (c) => {
  const ctx = await requireVendor(c);
  const u = requireUser(c);
  const { message } = await body(c, z.object({ message: z.string().trim().min(10).max(3000) }));
  const f = await one<any>('SELECT * FROM fulfillments WHERE id=$1 AND vendor_id=$2', [c.req.param('fid'), ctx.vendorId]);
  if (!f) throw notFound('Order');
  const t = await one<any>(`INSERT INTO support_tickets(user_id, vendor_id, order_id, kind, subject) VALUES ($1,$2,$3,'vendor_assistance','Vendor requested assistance') RETURNING id`, [u.id, ctx.vendorId, f.order_id]);
  await q(`INSERT INTO support_messages(ticket_id, author_user_id, author_role, body) VALUES ($1,$2,'vendor',$3)`, [t.id, u.id, message]);
  return c.json({ ticketId: t.id }, 201);
});

vendor.post('/extensions/:id/decision', async (c) => {
  const ctx = await requireVendor(c);
  const u = requireUser(c);
  const input = await body(c, z.object({ approve: z.boolean(), note: z.string().trim().max(500).optional() }));
  await decideExtension({ extensionId: c.req.param('id'), vendorId: ctx.vendorId, userId: u.id, approve: input.approve, note: input.note });
  return c.json({ ok: true });
});

// ───────────────────────── products ─────────────────────────
async function productForVendor(id: string, vendorId: string) {
  const p = await one<any>('SELECT * FROM products WHERE id=$1 AND vendor_id=$2', [id, vendorId]);
  if (!p) throw notFound('Product');
  return p;
}

async function editableProductDto(p: any) {
  const [images, cats, areas, hotels] = await Promise.all([
    q<any>('SELECT id, file_id, url, srcset, alt, sort_order FROM product_images WHERE product_id=$1 ORDER BY sort_order', [p.id]),
    q<any>('SELECT category_id FROM product_categories WHERE product_id=$1', [p.id]),
    q<any>('SELECT service_area_id FROM product_service_areas WHERE product_id=$1', [p.id]),
    q<any>('SELECT hotel_id FROM product_hotels WHERE product_id=$1', [p.id]),
  ]);
  return {
    id: p.id, slug: p.slug, status: p.status, name: p.name, description: p.description, specifications: p.specifications, condition: p.condition, currency: p.currency,
    dailyPrice: p.daily_price, firstDayPrice: p.first_day_price, additionalDayPrice: p.additional_day_price, weeklyPrice: p.weekly_price, monthlyPrice: p.monthly_price,
    quantityDiscounts: p.quantity_discounts, depositAmount: p.deposit_amount, deliveryFee: p.delivery_fee, totalQuantity: p.total_quantity, minRentalDays: p.min_rental_days,
    maxRentalDays: p.max_rental_days, leadDays: p.lead_days, rentalConditions: p.rental_conditions, returnInstructions: p.return_instructions, tags: p.tags,
    requiresVendorConfirmation: p.requires_vendor_confirmation, inventoryLocationId: p.inventory_location_id, categoryIds: cats.map((x) => x.category_id),
    serviceAreaIds: areas.map((x) => x.service_area_id), hotelIds: hotels.map((x) => x.hotel_id),
    images: images.map((i) => ({ id: i.id, fileId: i.file_id, url: i.url, srcset: i.srcset, alt: i.alt })),
    ratingAvg: p.rating_avg, ratingCount: p.rating_count, bookingCount: p.booking_count, viewCount: p.view_count, updatedAt: p.updated_at, createdAt: p.created_at,
  };
}

vendor.get('/products', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const status = c.req.query('status');
  const search = (c.req.query('q') ?? '').trim();
  const rows = await q<any>(
    `SELECT p.id, p.slug, p.name, p.status, p.currency, p.daily_price, p.first_day_price, p.total_quantity, p.rating_avg, p.rating_count, p.booking_count, p.view_count, p.updated_at,
        (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) AS image,
        (SELECT string_agg(a.name, ', ') FROM product_service_areas x JOIN service_areas a ON a.id=x.service_area_id WHERE x.product_id=p.id) AS areas
       FROM products p WHERE p.vendor_id=$1 AND ($2::text IS NULL OR p.status=$2) AND ($3::text = '' OR p.name ILIKE '%' || $3 || '%')
       ORDER BY p.updated_at DESC`,
    [ctx.vendorId, status && status !== 'all' ? status : null, search.replace(/[%_]/g, '')],
  );
  return c.json({
    products: rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name, status: r.status, currency: r.currency, dailyPrice: r.daily_price, firstDayPrice: r.first_day_price, totalQuantity: r.total_quantity, ratingAvg: r.rating_avg, ratingCount: r.rating_count, bookingCount: r.booking_count, viewCount: r.view_count, image: r.image, areas: r.areas, updatedAt: r.updated_at })),
  });
});

vendor.get('/products/:id', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  return c.json({ product: await editableProductDto(await productForVendor(c.req.param('id'), ctx.vendorId)) });
});

async function writeProduct(vendorId: string, userId: string, input: z.infer<typeof productInputSchema>, imageIds: string[], productId: string | null, publish: boolean) {
  if (input.firstDayPrice != null && input.additionalDayPrice == null) input.additionalDayPrice = input.dailyPrice;
  if (input.maxRentalDays < input.minRentalDays) throw badRequest('validation_failed', 'Maximum rental must be at least the minimum rental.', { fields: { maxRentalDays: 'Must be ≥ minimum' } });
  const allowedAreas = await q<any>('SELECT service_area_id FROM vendor_service_areas WHERE vendor_id=$1', [vendorId]);
  const allowed = new Set(allowedAreas.map((a) => a.service_area_id));
  if (input.serviceAreaIds.some((a) => !allowed.has(a))) throw badRequest('area_not_allowed', 'You can only list products in your approved cities. Request more cities in Business settings.');
  if (input.hotelIds.length) {
    const ok = await one<any>('SELECT count(*)::int n FROM hotels WHERE id = ANY($1::uuid[]) AND service_area_id = ANY($2::uuid[])', [input.hotelIds, input.serviceAreaIds]);
    if (ok.n !== input.hotelIds.length) throw badRequest('invalid_hotels', 'Associated hotels must be in the selected cities.');
  }
  if (input.inventoryLocationId) {
    const loc = await one('SELECT 1 FROM inventory_locations WHERE id=$1 AND vendor_id=$2', [input.inventoryLocationId, vendorId]);
    if (!loc) throw badRequest('invalid_location', 'Unknown inventory location.');
  }
  const files = imageIds.length ? await q<any>(`SELECT * FROM files WHERE id = ANY($1::uuid[]) AND vendor_id=$2 AND kind='product_image'`, [imageIds, vendorId]) : [];
  if (files.length !== new Set(imageIds).size) throw badRequest('invalid_images', 'Some images could not be found. Upload them again.');
  const vendorRow = await one<any>('SELECT status FROM vendor_profiles WHERE id=$1', [vendorId]);
  if (publish && vendorRow.status !== 'approved') throw forbidden('Your vendor account must be approved before products can be published.');
  if (publish && !files.length) throw badRequest('images_required', 'Add at least one photo before publishing.');
  const status = publish ? (env.PRODUCT_MODERATION ? 'pending_review' : 'active') : undefined;

  return tx(async (db) => {
    const cols = [input.name, input.description, JSON.stringify(input.specifications), input.condition, input.currency, input.dailyPrice, input.firstDayPrice ?? null, input.additionalDayPrice ?? null,
      input.weeklyPrice ?? null, input.monthlyPrice ?? null, JSON.stringify(input.quantityDiscounts), input.depositAmount, input.deliveryFee, input.totalQuantity, input.minRentalDays,
      input.maxRentalDays, input.leadDays, input.rentalConditions ?? null, input.returnInstructions ?? null, [...new Set(input.tags)], input.requiresVendorConfirmation, input.inventoryLocationId ?? null];
    let id = productId;
    if (!id) {
      const row = await one<any>(
        `INSERT INTO products(vendor_id, slug, status, name, description, specifications, condition, currency, daily_price, first_day_price, additional_day_price, weekly_price, monthly_price,
           quantity_discounts, deposit_amount, delivery_fee, total_quantity, min_rental_days, max_rental_days, lead_days, rental_conditions, return_instructions, tags, requires_vendor_confirmation, inventory_location_id, published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25, CASE WHEN $3='active' THEN now() END) RETURNING id`,
        [vendorId, await uniqueSlug('products', input.name), status ?? 'draft', ...cols],
        db,
      );
      id = row.id;
    } else {
      await q(
        `UPDATE products SET name=$2, description=$3, specifications=$4, condition=$5, currency=$6, daily_price=$7, first_day_price=$8, additional_day_price=$9, weekly_price=$10, monthly_price=$11,
           quantity_discounts=$12, deposit_amount=$13, delivery_fee=$14, total_quantity=$15, min_rental_days=$16, max_rental_days=$17, lead_days=$18, rental_conditions=$19, return_instructions=$20,
           tags=$21, requires_vendor_confirmation=$22, inventory_location_id=$23, status=coalesce($24, status), published_at = CASE WHEN coalesce($24,status)='active' THEN coalesce(published_at, now()) ELSE published_at END
         WHERE id=$1`,
        [id, ...cols, status ?? null],
        db,
      );
    }
    await q('DELETE FROM product_categories WHERE product_id=$1', [id], db);
    await q('INSERT INTO product_categories(product_id, category_id) SELECT $1, c.id FROM categories c WHERE c.id = ANY($2::uuid[])', [id, input.categoryIds], db);
    await q('DELETE FROM product_service_areas WHERE product_id=$1', [id], db);
    await q('INSERT INTO product_service_areas(product_id, service_area_id) SELECT $1, unnest($2::uuid[])', [id, input.serviceAreaIds], db);
    await q('DELETE FROM product_hotels WHERE product_id=$1', [id], db);
    if (input.hotelIds.length) await q('INSERT INTO product_hotels(product_id, hotel_id) SELECT $1, unnest($2::uuid[])', [id, input.hotelIds], db);
    await q('DELETE FROM product_images WHERE product_id=$1', [id], db);
    for (const [i, fid] of imageIds.entries()) {
      const f = files.find((x) => x.id === fid);
      await q(`INSERT INTO product_images(product_id, file_id, url, srcset, alt, sort_order) VALUES ($1,$2,$3,$4,$5,$6)`, [id, f.id, `/uploads/${f.path}`, srcsetOf(f), input.name, i], db);
    }
    await audit(productId ? 'product.updated' : 'product.created', 'product', id, { publish }, { db, actorId: userId, role: 'vendor' });
    if (publish && status === 'active') await recordEvent('vendor_product_published', { productId: id!, vendorId }, userId, db);
    return one<any>('SELECT * FROM products WHERE id=$1', [id], db);
  });
}

export function srcsetOf(f: any): string | null {
  const v = f.variants ?? {};
  const parts = Object.entries(v).map(([w, p]) => `/uploads/${p} ${w}w`);
  return parts.length ? parts.join(', ') : null;
}

const productWriteSchema = z.object({ product: productInputSchema, imageIds: z.array(z.string().uuid()).max(12).default([]), publish: z.boolean().default(false) });

vendor.post('/products', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const u = requireUser(c);
  const input = await body(c, productWriteSchema);
  const p = await writeProduct(ctx.vendorId, u.id, input.product, input.imageIds, null, input.publish);
  return c.json({ product: await editableProductDto(p) }, 201);
});

vendor.put('/products/:id', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const u = requireUser(c);
  const existing = await productForVendor(c.req.param('id'), ctx.vendorId);
  if (existing.status === 'archived') throw conflict('archived', 'Reactivate this product before editing it.');
  const input = await body(c, productWriteSchema);
  const p = await writeProduct(ctx.vendorId, u.id, input.product, input.imageIds, existing.id, input.publish);
  return c.json({ product: await editableProductDto(p) });
});

vendor.post('/products/:id/duplicate', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const p = await productForVendor(c.req.param('id'), ctx.vendorId);
  const copy = await tx(async (db) => {
    const row = await one<any>(
      `INSERT INTO products(vendor_id, slug, status, name, description, specifications, condition, currency, daily_price, first_day_price, additional_day_price, weekly_price, monthly_price,
         quantity_discounts, deposit_amount, delivery_fee, total_quantity, min_rental_days, max_rental_days, lead_days, rental_conditions, return_instructions, tags, requires_vendor_confirmation, inventory_location_id)
       SELECT vendor_id, $2, 'draft', name || ' (copy)', description, specifications, condition, currency, daily_price, first_day_price, additional_day_price, weekly_price, monthly_price,
         quantity_discounts, deposit_amount, delivery_fee, total_quantity, min_rental_days, max_rental_days, lead_days, rental_conditions, return_instructions, tags, requires_vendor_confirmation, inventory_location_id
         FROM products WHERE id=$1 RETURNING *`,
      [p.id, await uniqueSlug('products', `${p.name} copy`)],
      db,
    );
    for (const t of ['product_categories(product_id, category_id) SELECT $2, category_id FROM product_categories', 'product_service_areas(product_id, service_area_id) SELECT $2, service_area_id FROM product_service_areas', 'product_hotels(product_id, hotel_id) SELECT $2, hotel_id FROM product_hotels'])
      await q(`INSERT INTO ${t} WHERE product_id=$1`, [p.id, row.id], db);
    await q(`INSERT INTO product_images(product_id, file_id, url, srcset, alt, sort_order) SELECT $2, file_id, url, srcset, alt, sort_order FROM product_images WHERE product_id=$1`, [p.id, row.id], db);
    return row;
  });
  return c.json({ product: await editableProductDto(copy) }, 201);
});

const STATUS_ACTIONS: Record<string, { from: string[]; to: string }> = {
  pause: { from: ['active'], to: 'paused' },
  activate: { from: ['paused', 'draft', 'archived', 'rejected'], to: 'active' },
  archive: { from: ['active', 'paused', 'draft', 'rejected', 'pending_review'], to: 'archived' },
};

async function applyStatus(vendorId: string, ids: string[], action: keyof typeof STATUS_ACTIONS, userId: string) {
  const a = STATUS_ACTIONS[action];
  let to = a.to;
  if (action === 'activate') {
    const v = await one<any>('SELECT status FROM vendor_profiles WHERE id=$1', [vendorId]);
    if (v.status !== 'approved') throw forbidden('Your vendor account must be approved before products can be published.');
    const noImages = await one<any>(`SELECT count(*)::int n FROM products p WHERE p.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)`, [ids]);
    if (noImages.n) throw badRequest('images_required', 'Products need at least one photo before they can be published.');
    if (env.PRODUCT_MODERATION) to = 'pending_review';
  }
  const rows = await q<any>(
    `UPDATE products SET status=$3, published_at = CASE WHEN $3='active' THEN coalesce(published_at, now()) ELSE published_at END
      WHERE vendor_id=$1 AND id = ANY($2::uuid[]) AND status = ANY($4) RETURNING id`,
    [vendorId, ids, to, a.from],
  );
  for (const r of rows) await audit(`product.${action}`, 'product', r.id, null, { actorId: userId, role: 'vendor' });
  if (to === 'active') for (const r of rows) await recordEvent('vendor_product_published', { productId: r.id, vendorId }, userId);
  return rows.length;
}

vendor.post('/products/:id/status', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const u = requireUser(c);
  const { action } = await body(c, z.object({ action: z.enum(['pause', 'activate', 'archive']) }));
  await productForVendor(c.req.param('id'), ctx.vendorId);
  const n = await applyStatus(ctx.vendorId, [c.req.param('id')], action, u.id);
  if (!n) throw conflict('invalid_transition', 'This product cannot be changed that way from its current status.');
  return c.json({ ok: true });
});

vendor.post('/products/bulk', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const u = requireUser(c);
  const input = await body(
    c,
    z.object({
      ids: z.array(z.string().uuid()).min(1).max(200),
      action: z.enum(['pause', 'activate', 'archive', 'adjust_price', 'set_delivery_fee']),
      percent: z.number().int().min(-90).max(500).optional(),
      deliveryFee: z.number().int().min(0).max(100_000).optional(),
    }),
  );
  let updated = 0;
  if (input.action === 'adjust_price') {
    if (!input.percent) throw badRequest('percent_required', 'Enter a percentage.');
    const f = `(100 + ${input.percent}) / 100.0`;
    const rows = await q(
      `UPDATE products SET daily_price = GREATEST(100, round(daily_price * ${f})), first_day_price = round(first_day_price * ${f}), additional_day_price = round(additional_day_price * ${f}),
         weekly_price = round(weekly_price * ${f}), monthly_price = round(monthly_price * ${f}) WHERE vendor_id=$1 AND id = ANY($2::uuid[]) RETURNING id`,
      [ctx.vendorId, input.ids],
    );
    updated = rows.length;
  } else if (input.action === 'set_delivery_fee') {
    if (input.deliveryFee == null) throw badRequest('fee_required', 'Enter a delivery fee.');
    updated = (await q('UPDATE products SET delivery_fee=$3 WHERE vendor_id=$1 AND id = ANY($2::uuid[]) RETURNING id', [ctx.vendorId, input.ids, input.deliveryFee])).length;
  } else updated = await applyStatus(ctx.vendorId, input.ids, input.action, u.id);
  await audit('product.bulk', 'vendor', ctx.vendorId, { action: input.action, count: updated }, { actorId: u.id, role: 'vendor' });
  return c.json({ updated });
});

// ───────────────────────── inventory ─────────────────────────
vendor.get('/inventory', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const today = todayInZone('UTC');
  const rows = await q<any>(
    `SELECT p.id, p.name, p.status, p.total_quantity, l.name AS location_name,
       (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) AS image,
       (SELECT coalesce(sum(r.quantity),0)::int FROM inventory_reservations r JOIN order_items oi ON oi.reservation_id=r.id JOIN fulfillments f ON f.id=oi.fulfillment_id
          WHERE r.product_id=p.id AND r.status='confirmed' AND $2::date BETWEEN r.start_date AND r.end_date AND f.status IN ('delivered','active','awaiting_collection','disputed')) AS rented,
       (SELECT coalesce(sum(r.quantity),0)::int FROM inventory_reservations r WHERE r.product_id=p.id AND $2::date BETWEEN r.start_date AND r.end_date AND (r.status='confirmed' OR (r.status='hold' AND r.expires_at>now()))) AS reserved_today,
       (SELECT coalesce(sum(b.quantity),0)::int FROM inventory_blocks b WHERE b.product_id=p.id AND $2::date BETWEEN b.start_date AND b.end_date AND b.reason IN ('damaged','lost')) AS damaged,
       (SELECT coalesce(sum(b.quantity),0)::int FROM inventory_blocks b WHERE b.product_id=p.id AND $2::date BETWEEN b.start_date AND b.end_date AND b.reason IN ('maintenance','unavailable')) AS maintenance,
       (SELECT count(*)::int FROM inventory_reservations r WHERE r.product_id=p.id AND r.status='confirmed' AND r.start_date > $2::date) AS upcoming_reservations,
       (SELECT count(*)::int FROM inventory_reservations r WHERE r.product_id=p.id AND r.status='confirmed' AND r.end_date BETWEEN $2::date AND $2::date + 7) AS scheduled_returns
       FROM products p LEFT JOIN inventory_locations l ON l.id=p.inventory_location_id WHERE p.vendor_id=$1 AND p.status <> 'archived' ORDER BY p.name`,
    [ctx.vendorId, today],
  );
  const blocks = await q<any>(`SELECT b.*, p.name AS product_name FROM inventory_blocks b JOIN products p ON p.id=b.product_id WHERE p.vendor_id=$1 AND b.end_date >= $2::date ORDER BY b.start_date`, [ctx.vendorId, today]);
  return c.json({
    today,
    items: rows.map((r) => ({
      productId: r.id, name: r.name, status: r.status, image: r.image, location: r.location_name, total: r.total_quantity, rented: r.rented,
      reserved: Math.max(0, r.reserved_today - r.rented), damaged: r.damaged, maintenance: r.maintenance,
      available: Math.max(0, r.total_quantity - r.reserved_today - r.damaged - r.maintenance), upcomingReservations: r.upcoming_reservations, scheduledReturns: r.scheduled_returns,
    })),
    blocks: blocks.map((b) => ({ id: b.id, productId: b.product_id, productName: b.product_name, quantity: b.quantity, startDate: b.start_date, endDate: b.end_date, reason: b.reason, note: b.note })),
  });
});

vendor.patch('/inventory/:productId', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const { totalQuantity } = await body(c, z.object({ totalQuantity: z.number().int().min(0).max(10_000) }));
  const p = await productForVendor(c.req.param('productId'), ctx.vendorId);
  // Cannot reduce stock below what is already committed on any future day.
  const peak = await one<any>(
    `SELECT coalesce(max(u),0)::int AS peak FROM (SELECT (SELECT coalesce(sum(r.quantity),0) FROM inventory_reservations r WHERE r.product_id=$1 AND d::date BETWEEN r.start_date AND r.end_date AND (r.status='confirmed' OR (r.status='hold' AND r.expires_at>now()))) AS u
       FROM generate_series(current_date, current_date + 365, interval '1 day') d) x`,
    [p.id],
  );
  if (totalQuantity < peak.peak) throw conflict('stock_committed', `You have up to ${peak.peak} unit(s) booked on some dates. Stock can't go below that.`);
  await q('UPDATE products SET total_quantity=$2 WHERE id=$1', [p.id, totalQuantity]);
  return c.json({ ok: true });
});

vendor.get('/inventory/:productId/calendar', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const p = await productForVendor(c.req.param('productId'), ctx.vendorId);
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) throw badRequest('invalid_range', 'Invalid range');
  const usage = await dailyUsage(p.id, from, to);
  return c.json({ total: p.total_quantity, days: usage.map((u) => ({ date: u.date, reserved: u.reserved, blocked: u.blocked, available: Math.max(0, p.total_quantity - u.reserved - u.blocked) })) });
});

vendor.post('/inventory/blocks', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const u = requireUser(c);
  const input = await body(c, z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(10_000), startDate: z.string().refine(isIsoDate), endDate: z.string().refine(isIsoDate), reason: z.enum(['maintenance', 'damaged', 'unavailable', 'lost']), note: z.string().trim().max(500).optional() }));
  if (input.endDate < input.startDate) throw badRequest('invalid_range', 'End date must be after start date.');
  const b = await tx(async (db) => {
    await q('SELECT id FROM products WHERE id=$1 AND vendor_id=$2 FOR UPDATE', [input.productId, ctx.vendorId], db);
    const p = await one<any>('SELECT * FROM products WHERE id=$1 AND vendor_id=$2', [input.productId, ctx.vendorId], db);
    if (!p) throw notFound('Product');
    const usage = await dailyUsage(p.id, input.startDate, input.endDate, db);
    const minFree = Math.min(...usage.map((x) => p.total_quantity - x.reserved - x.blocked));
    if (minFree < input.quantity) throw conflict('reserved', `Only ${Math.max(0, minFree)} unit(s) are free on every selected day — the rest are booked or already blocked.`);
    return one<any>(`INSERT INTO inventory_blocks(product_id, quantity, start_date, end_date, reason, note, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [p.id, input.quantity, input.startDate, input.endDate, input.reason, input.note ?? null, u.id], db);
  });
  return c.json({ block: { id: b.id } }, 201);
});
vendor.delete('/inventory/blocks/:id', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  await q('DELETE FROM inventory_blocks b USING products p WHERE b.id=$1 AND p.id=b.product_id AND p.vendor_id=$2', [c.req.param('id'), ctx.vendorId]);
  return c.json({ ok: true });
});

vendor.get('/locations', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const rows = await q<any>(`SELECT l.*, h.name AS hotel_name, a.name AS area_name FROM inventory_locations l LEFT JOIN hotels h ON h.id=l.hotel_id LEFT JOIN service_areas a ON a.id=l.service_area_id WHERE l.vendor_id=$1 ORDER BY l.name`, [ctx.vendorId]);
  return c.json({ locations: rows.map((l) => ({ id: l.id, name: l.name, kind: l.kind, hotelId: l.hotel_id, hotelName: l.hotel_name, serviceAreaId: l.service_area_id, areaName: l.area_name, address: l.address })) });
});
vendor.post('/locations', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const input = await body(c, z.object({ name: z.string().trim().min(2).max(120), kind: z.enum(['hotel', 'warehouse', 'vendor_location', 'other']), hotelId: z.string().uuid().nullable().optional(), serviceAreaId: z.string().uuid().nullable().optional(), address: z.string().trim().max(400).nullable().optional() }));
  const l = await one<any>(`INSERT INTO inventory_locations(vendor_id, name, kind, hotel_id, service_area_id, address) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [ctx.vendorId, input.name, input.kind, input.hotelId ?? null, input.serviceAreaId ?? null, input.address ?? null]);
  return c.json({ id: l.id }, 201);
});
vendor.delete('/locations/:id', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  await q('DELETE FROM inventory_locations WHERE id=$1 AND vendor_id=$2', [c.req.param('id'), ctx.vendorId]);
  return c.json({ ok: true });
});

// ───────────────────────── calendar ─────────────────────────
vendor.get('/calendar', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) throw badRequest('invalid_range', 'Invalid range');
  const productId = c.req.query('productId') || null;
  const status = c.req.query('status') || null;
  const locationId = c.req.query('locationId') || null;
  const rentals = await q<any>(
    `SELECT oi.id, oi.product_id, oi.product_name, oi.quantity, oi.start_date, oi.end_date, f.status, f.id AS fulfillment_id, o.id AS order_id, o.number, o.customer_name
       FROM order_items oi JOIN fulfillments f ON f.id=oi.fulfillment_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id
      WHERE f.vendor_id=$1 AND o.paid_at IS NOT NULL AND f.status <> 'cancelled' AND oi.start_date <= $3 AND oi.end_date >= $2
        AND ($4::uuid IS NULL OR oi.product_id=$4) AND ($5::text IS NULL OR f.status=$5) AND ($6::uuid IS NULL OR p.inventory_location_id=$6)`,
    [ctx.vendorId, from, to, productId, status, locationId],
  );
  const legs = await q<any>(
    `SELECT d.kind, d.scheduled_date, d.status, f.id AS fulfillment_id, o.id AS order_id, o.number, o.accommodation_name, o.delivery_address
       FROM deliveries d JOIN fulfillments f ON f.id=d.fulfillment_id JOIN orders o ON o.id=f.order_id
      WHERE f.vendor_id=$1 AND d.status <> 'cancelled' AND d.scheduled_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR f.status=$4)`,
    [ctx.vendorId, from, to, status],
  );
  const blocks = await q<any>(
    `SELECT b.*, p.name AS product_name FROM inventory_blocks b JOIN products p ON p.id=b.product_id
      WHERE p.vendor_id=$1 AND b.start_date <= $3 AND b.end_date >= $2 AND ($4::uuid IS NULL OR b.product_id=$4) AND ($5::uuid IS NULL OR p.inventory_location_id=$5)`,
    [ctx.vendorId, from, to, productId, locationId],
  );
  return c.json({
    rentals: rentals.map((r) => ({ id: r.id, productId: r.product_id, productName: r.product_name, quantity: r.quantity, startDate: r.start_date, endDate: r.end_date, status: r.status, fulfillmentId: r.fulfillment_id, orderId: r.order_id, orderNumber: r.number, customerName: r.customer_name })),
    legs: legs.map((l) => ({ kind: l.kind, date: l.scheduled_date, status: l.status, fulfillmentId: l.fulfillment_id, orderId: l.order_id, orderNumber: l.number, place: l.accommodation_name ?? l.delivery_address })),
    blocks: blocks.map((b) => ({ id: b.id, productId: b.product_id, productName: b.product_name, quantity: b.quantity, startDate: b.start_date, endDate: b.end_date, reason: b.reason })),
  });
});

// ───────────────────────── finances ─────────────────────────
vendor.get('/finances', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const { from, to } = range(c);
  const v = await one<any>('SELECT commission_bps, stripe_account_id, stripe_charges_enabled, stripe_payouts_enabled, stripe_details_submitted FROM vendor_profiles WHERE id=$1', [ctx.vendorId]);
  const sum = await vendorFinancialSummary(ctx.vendorId, from, to);
  const payouts = await q<any>(
    `SELECT p.*, o.number FROM payouts p JOIN fulfillments f ON f.id=p.fulfillment_id JOIN orders o ON o.id=f.order_id WHERE p.vendor_id=$1 ORDER BY p.created_at DESC LIMIT 100`,
    [ctx.vendorId],
  );
  const pending = await q<any>(
    `SELECT f.* FROM fulfillments f JOIN orders o ON o.id=f.order_id WHERE f.vendor_id=$1 AND o.paid_at IS NOT NULL AND f.status <> 'cancelled'
       AND NOT EXISTS (SELECT 1 FROM payouts p WHERE p.fulfillment_id=f.id AND p.status IN ('paid','cancelled'))`,
    [ctx.vendorId],
  );
  return c.json({
    range: { from, to },
    currency: 'EUR',
    summary: { gross: sum.gross, commission: sum.commission, processingFees: 0, refunds: sum.refunds, netEarnings: sum.earnings, commissionBps: v.commission_bps },
    pendingPayouts: pending.reduce((s, f) => s + payoutAmount(f), 0),
    completedPayouts: payouts.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0),
    payouts: payouts.map((p) => ({ id: p.id, orderNumber: p.number, amount: p.amount, currency: p.currency, status: p.status, availableOn: p.available_on, paidAt: p.paid_at, transferId: p.stripe_transfer_id, failureReason: p.failure_reason })),
    stripe: { mode: env.PAYMENTS_MODE, connected: Boolean(v.stripe_account_id), chargesEnabled: v.stripe_charges_enabled, payoutsEnabled: v.stripe_payouts_enabled, detailsSubmitted: v.stripe_details_submitted },
  });
});

async function ledger(vendorId: string, from: string, to: string) {
  return q<any>(
    `SELECT f.id, o.number, o.paid_at, f.start_date, f.end_date, f.status, f.rental_net, f.delivery_fee, f.commission, f.commission_bps, f.refunded_amount, f.vendor_earnings, f.deposit, f.deposit_refunded, o.currency,
        p.status AS payout_status, p.amount AS payout_amount, p.paid_at AS payout_paid_at
       FROM fulfillments f JOIN orders o ON o.id=f.order_id LEFT JOIN payouts p ON p.fulfillment_id=f.id
      WHERE f.vendor_id=$1 AND o.paid_at IS NOT NULL AND o.paid_at::date BETWEEN $2 AND $3 ORDER BY o.paid_at DESC`,
    [vendorId, from, to],
  );
}

vendor.get('/finances/transactions', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const { from, to } = range(c);
  const rows = await ledger(ctx.vendorId, from, to);
  return c.json({
    transactions: rows.map((r) => ({
      fulfillmentId: r.id, orderNumber: r.number, paidAt: r.paid_at, startDate: r.start_date, endDate: r.end_date, status: r.status, currency: r.currency,
      gross: r.rental_net + r.delivery_fee, commission: r.commission, commissionBps: r.commission_bps, refunds: r.refunded_amount, earnings: r.vendor_earnings,
      expectedPayout: r.status === 'cancelled' ? 0 : payoutAmount(r), payoutStatus: r.payout_status, payoutPaidAt: r.payout_paid_at,
    })),
  });
});

vendor.get('/finances/export.csv', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const { from, to } = range(c);
  const rows = await ledger(ctx.vendorId, from, to);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const m = (n: number) => (n / 100).toFixed(2);
  const lines = [
    ['Order', 'Paid at', 'Rental start', 'Rental end', 'Status', 'Currency', 'Gross (rental + delivery)', 'Commission rate %', 'Platform commission', 'Customer refunds', 'Net earnings', 'Expected payout', 'Payout status'].map(esc).join(','),
    ...rows.map((r) =>
      [r.number, new Date(r.paid_at).toISOString(), r.start_date, r.end_date, r.status, r.currency, m(r.rental_net + r.delivery_fee), (r.commission_bps / 100).toFixed(2), m(r.commission), m(r.refunded_amount), m(r.vendor_earnings), m(r.status === 'cancelled' ? 0 : payoutAmount(r)), r.payout_status ?? 'not scheduled']
        .map(esc)
        .join(','),
    ),
  ];
  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="roomsir-statement-${from}-${to}.csv"`);
  return c.body(lines.join('\n'));
});

vendor.post('/finances/connect/onboarding', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner'] });
  const u = requireUser(c);
  return c.json({ url: await createVendorOnboardingLink(ctx.vendorId, u.id) });
});
vendor.post('/finances/connect/dashboard', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'] });
  return c.json({ url: await createVendorDashboardLink(ctx.vendorId) });
});

// ───────────────────────── settings & team ─────────────────────────
const SENSITIVE = ['name', 'legalName', 'registrationNumber', 'vatNumber', 'address', 'serviceAreaIds'] as const;

vendor.get('/settings', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const v = await one<any>('SELECT * FROM vendor_profiles WHERE id=$1', [ctx.vendorId]);
  const areas = await q<any>('SELECT a.id, a.name FROM vendor_service_areas x JOIN service_areas a ON a.id=x.service_area_id WHERE x.vendor_id=$1', [v.id]);
  const changes = await q<any>(`SELECT id, changes, status, review_note, created_at FROM vendor_change_requests WHERE vendor_id=$1 ORDER BY created_at DESC LIMIT 10`, [v.id]);
  return c.json({
    settings: {
      id: v.id, status: v.status, name: v.name, slug: v.slug, legalName: v.legal_name, registrationNumber: v.registration_number, vatNumber: v.vat_number, address: v.address,
      description: v.description, logoUrl: v.logo_url, contactName: v.contact_name, contactEmail: v.contact_email, contactPhone: v.contact_phone, website: v.website,
      operatingHours: v.operating_hours, deliveryCapabilities: v.delivery_capabilities, deliveryConditions: v.delivery_conditions, collectionArrangements: v.collection_arrangements,
      autoAcceptOrders: v.auto_accept_orders, commissionBps: v.commission_bps, serviceAreas: areas,
    },
    changeRequests: changes.map((x) => ({ id: x.id, changes: x.changes, status: x.status, reviewNote: x.review_note, createdAt: x.created_at })),
    role: ctx.role,
  });
});

vendor.patch('/settings', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner', 'manager'], approved: false });
  const u = requireUser(c);
  const input = await body(
    c,
    z.object({
      description: z.string().trim().max(3000).optional(),
      logoFileId: z.string().uuid().nullable().optional(),
      contactName: z.string().trim().max(120).optional(),
      contactEmail: emailSchema.optional(),
      contactPhone: z.string().trim().max(30).optional(),
      website: z.string().trim().url().max(300).or(z.literal('')).optional(),
      operatingHours: z.record(z.string(), z.object({ open: z.string().regex(/^\d{2}:\d{2}$/), close: z.string().regex(/^\d{2}:\d{2}$/), closed: z.boolean() })).optional(),
      deliveryCapabilities: z.array(z.enum(['own_delivery', 'courier', 'hotel_front_desk', 'customer_pickup'])).optional(),
      deliveryConditions: z.string().trim().max(2000).optional(),
      collectionArrangements: z.string().trim().max(2000).optional(),
      autoAcceptOrders: z.boolean().optional(),
      // Changes below require administrator approval
      name: z.string().trim().min(2).max(160).optional(),
      legalName: z.string().trim().min(2).max(200).optional(),
      registrationNumber: z.string().trim().max(60).optional(),
      vatNumber: z.string().trim().max(40).optional(),
      address: z.string().trim().max(400).optional(),
      serviceAreaIds: z.array(z.string().uuid()).min(1).optional(),
    }),
  );
  let logoUrl: string | undefined;
  if (input.logoFileId) {
    const f = await one<any>(`SELECT path FROM files WHERE id=$1 AND vendor_id=$2 AND kind='logo'`, [input.logoFileId, ctx.vendorId]);
    if (!f) throw badRequest('invalid_file', 'Invalid logo');
    logoUrl = `/uploads/${f.path}`;
  }
  await q(
    `UPDATE vendor_profiles SET description=coalesce($2,description), logo_url=CASE WHEN $3::boolean THEN $4 ELSE logo_url END, contact_name=coalesce($5,contact_name),
       contact_email=coalesce($6,contact_email), contact_phone=coalesce($7,contact_phone), website=CASE WHEN $8::text IS NULL THEN website ELSE nullif($8,'') END,
       operating_hours=coalesce($9,operating_hours), delivery_capabilities=coalesce($10,delivery_capabilities), delivery_conditions=coalesce($11,delivery_conditions),
       collection_arrangements=coalesce($12,collection_arrangements), auto_accept_orders=coalesce($13,auto_accept_orders) WHERE id=$1`,
    [ctx.vendorId, input.description ?? null, input.logoFileId !== undefined, input.logoFileId === null ? null : (logoUrl ?? null), input.contactName ?? null, input.contactEmail ?? null, input.contactPhone ?? null,
      input.website ?? null, input.operatingHours ? JSON.stringify(input.operatingHours) : null, input.deliveryCapabilities ?? null, input.deliveryConditions ?? null, input.collectionArrangements ?? null, input.autoAcceptOrders ?? null],
  );
  const sensitive = Object.fromEntries(SENSITIVE.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
  let changeRequest = null;
  if (Object.keys(sensitive).length) {
    if (ctx.role !== 'owner') throw forbidden('Only the owner can request changes to legal details or cities.');
    changeRequest = await one<any>(`INSERT INTO vendor_change_requests(vendor_id, changes, requested_by) VALUES ($1,$2,$3) RETURNING id, status`, [ctx.vendorId, JSON.stringify(sensitive), u.id]);
  }
  await audit('vendor.settings_updated', 'vendor', ctx.vendorId, { fields: Object.keys(input) }, { c, role: 'vendor' });
  return c.json({ ok: true, changeRequest });
});

vendor.get('/team', async (c) => {
  const ctx = await requireVendor(c, { approved: false });
  const members = await q<any>(`SELECT m.user_id, m.role, m.created_at, u.full_name, u.email FROM vendor_members m JOIN users u ON u.id=m.user_id WHERE m.vendor_id=$1 ORDER BY m.created_at`, [ctx.vendorId]);
  const invites = await q<any>(`SELECT id, email, role, created_at FROM vendor_invitations WHERE vendor_id=$1 AND accepted_at IS NULL`, [ctx.vendorId]);
  return c.json({
    members: members.map((m) => ({ userId: m.user_id, role: m.role, name: m.full_name, email: m.email, since: m.created_at })),
    invitations: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.created_at })),
    myRole: ctx.role,
  });
});
vendor.post('/team/invitations', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner'] });
  const u = requireUser(c);
  const input = await body(c, z.object({ email: emailSchema, role: z.enum(['manager', 'staff']) }));
  const v = await one<any>('SELECT name FROM vendor_profiles WHERE id=$1', [ctx.vendorId]);
  const inv = await one<any>(
    `INSERT INTO vendor_invitations(vendor_id, email, role, invited_by) VALUES ($1,$2,$3,$4) ON CONFLICT (vendor_id, email) DO UPDATE SET role=$3, accepted_at=NULL RETURNING id`,
    [ctx.vendorId, input.email, input.role, u.id],
  );
  await enqueue('email', { to: input.email, template: 'vendor_invitation', content: { subject: `You're invited to ${v.name} on Roomsir`, heading: `Join ${v.name} on Roomsir`, paragraphs: [`${u.fullName} invited you to help manage ${v.name} as ${input.role}. Sign in or create a Roomsir account with this email to accept.`], cta: { label: 'Open Roomsir', url: appLink('/account') } } }, { dedupeKey: `email:invite:${inv.id}:${Date.now()}` });
  return c.json({ id: inv.id }, 201);
});
vendor.delete('/team/invitations/:id', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner'] });
  await q('DELETE FROM vendor_invitations WHERE id=$1 AND vendor_id=$2', [c.req.param('id'), ctx.vendorId]);
  return c.json({ ok: true });
});
vendor.delete('/team/members/:userId', async (c) => {
  const ctx = await requireVendor(c, { roles: ['owner'] });
  const target = await one<any>('SELECT role FROM vendor_members WHERE vendor_id=$1 AND user_id=$2', [ctx.vendorId, c.req.param('userId')]);
  if (!target) throw notFound('Member');
  if (target.role === 'owner') throw badRequest('owner', 'Owners cannot be removed here.');
  await q('DELETE FROM vendor_members WHERE vendor_id=$1 AND user_id=$2', [ctx.vendorId, c.req.param('userId')]);
  return c.json({ ok: true });
});

export { formatMoney };
