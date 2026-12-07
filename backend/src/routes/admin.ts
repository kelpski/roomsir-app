import { Hono } from 'hono';
import { z } from 'zod';
import { FULFILLMENT_STATUSES } from '@roomsir/validation';
import { one, q, tx } from '../db';
import { body, notFound, badRequest } from '../lib/http';
import { requireAdmin } from '../lib/auth';
import { notify, appLink } from '../lib/notify';
import { enqueue } from '../lib/jobs';
import { audit } from '../lib/audit';
import { updateOrderStatus } from '../services/orders';
import { processRefund } from '../services/refunds';

/**
 * Administration API consumed by the separate admin.roomsir.com Control
 * Center. Every route requires the admin role (checked server-side).
 */
export const admin = new Hono();
admin.use('*', async (c, next) => {
  requireAdmin(c);
  await next();
});

admin.get('/overview', async (c) => {
  const s = await one<any>(`SELECT
     (SELECT count(*)::int FROM users WHERE deleted_at IS NULL) users,
     (SELECT count(*)::int FROM vendor_profiles WHERE status='approved') vendors,
     (SELECT count(*)::int FROM vendor_profiles WHERE status IN ('pending','under_review')) applications,
     (SELECT count(*)::int FROM products WHERE status='active') products,
     (SELECT count(*)::int FROM products WHERE status='pending_review') products_pending,
     (SELECT count(*)::int FROM orders WHERE paid_at IS NOT NULL) orders,
     (SELECT coalesce(sum(total),0)::bigint FROM orders WHERE paid_at IS NOT NULL) gbv,
     (SELECT coalesce(sum(platform_revenue),0)::bigint FROM orders WHERE paid_at IS NOT NULL) platform_revenue,
     (SELECT coalesce(sum(amount_refunded),0)::bigint FROM orders) refunds,
     (SELECT count(*)::int FROM disputes WHERE status IN ('open','under_review')) open_disputes,
     (SELECT count(*)::int FROM support_tickets WHERE status IN ('open','pending')) open_tickets,
     (SELECT count(*)::int FROM jobs WHERE status='failed') failed_jobs`);
  return c.json({ overview: s });
});

admin.get('/vendor-applications', async (c) => {
  const status = c.req.query('status') ?? 'pending';
  const rows = await q<any>(`SELECT v.*, (SELECT array_agg(a.name) FROM vendor_service_areas x JOIN service_areas a ON a.id=x.service_area_id WHERE x.vendor_id=v.id) areas FROM vendor_profiles v WHERE v.status=$1 ORDER BY v.submitted_at NULLS LAST`, [status]);
  return c.json({ applications: rows });
});

admin.post('/vendors/:id/decision', async (c) => {
  const a = requireAdmin(c);
  const input = await body(c, z.object({ status: z.enum(['under_review', 'approved', 'rejected', 'suspended']), note: z.string().trim().max(2000).optional(), commissionBps: z.number().int().min(0).max(5000).optional() }));
  const v = await tx(async (db) => {
    const v = await one<any>(`UPDATE vendor_profiles SET status=$2, review_note=$3, reviewed_at=now(), commission_bps=coalesce($4, commission_bps) WHERE id=$1 RETURNING *`, [c.req.param('id'), input.status, input.note ?? null, input.commissionBps ?? null], db);
    if (!v) throw notFound('Vendor');
    if (input.status === 'approved') await q(`INSERT INTO user_roles(user_id, role) SELECT user_id, 'vendor' FROM vendor_members WHERE vendor_id=$1 ON CONFLICT DO NOTHING`, [v.id], db);
    if (input.status === 'suspended') await q(`UPDATE products SET status='paused' WHERE vendor_id=$1 AND status='active'`, [v.id], db);
    await audit(`vendor.${input.status}`, 'vendor', v.id, { note: input.note }, { db, actorId: a.id, role: 'admin' });
    return v;
  });
  const owner = await one<any>(`SELECT user_id FROM vendor_members WHERE vendor_id=$1 AND role='owner' LIMIT 1`, [v.id]);
  if (owner) {
    const titles: Record<string, string> = { under_review: 'Your vendor application is under review', approved: 'Welcome to Roomsir — you are approved!', rejected: 'Update on your vendor application', suspended: 'Your vendor account is suspended' };
    const bodies: Record<string, string> = {
      under_review: 'Our team is reviewing your details.',
      approved: 'You can now switch to vendor mode, connect Stripe for payouts and publish your products.',
      rejected: input.note ?? 'Unfortunately we could not approve your application at this time. You can update and resubmit it.',
      suspended: input.note ?? 'Please contact Roomsir support.',
    };
    await notify({ userId: owner.user_id, kind: 'vendor_application', title: titles[input.status], body: bodies[input.status], link: input.status === 'approved' ? '/vendor' : '/vendor/apply', dedupeKey: `vendor_status:${v.id}:${input.status}:${Date.now()}`, email: { category: 'account', template: `vendor_${input.status}`, content: { subject: titles[input.status], heading: titles[input.status], paragraphs: [bodies[input.status]], cta: { label: 'Open Roomsir', url: appLink(input.status === 'approved' ? '/vendor' : '/vendor/apply') } } } });
  }
  if (input.status === 'approved') await enqueue('discord', { channel: 'vendors', content: `✅ Vendor approved: ${v.name}` }, { dedupeKey: `discord:vendor_ok:${v.id}` });
  return c.json({ vendor: { id: v.id, status: v.status } });
});

admin.post('/vendor-change-requests/:id/decision', async (c) => {
  const a = requireAdmin(c);
  const { approve, note } = await body(c, z.object({ approve: z.boolean(), note: z.string().max(1000).optional() }));
  await tx(async (db) => {
    const r = await one<any>(`UPDATE vendor_change_requests SET status=$2, review_note=$3, reviewed_at=now() WHERE id=$1 AND status='pending' RETURNING *`, [c.req.param('id'), approve ? 'approved' : 'rejected', note ?? null], db);
    if (!r) throw notFound('Change request');
    if (approve) {
      const ch = r.changes;
      await q(`UPDATE vendor_profiles SET name=coalesce($2,name), legal_name=coalesce($3,legal_name), registration_number=coalesce($4,registration_number), vat_number=coalesce($5,vat_number), address=coalesce($6,address) WHERE id=$1`, [r.vendor_id, ch.name ?? null, ch.legalName ?? null, ch.registrationNumber ?? null, ch.vatNumber ?? null, ch.address ?? null], db);
      if (ch.serviceAreaIds) {
        await q('DELETE FROM vendor_service_areas WHERE vendor_id=$1', [r.vendor_id], db);
        await q('INSERT INTO vendor_service_areas(vendor_id, service_area_id) SELECT $1, unnest($2::uuid[])', [r.vendor_id, ch.serviceAreaIds], db);
      }
    }
    await audit('vendor.change_request', 'vendor', r.vendor_id, { approve }, { db, actorId: a.id, role: 'admin' });
  });
  return c.json({ ok: true });
});

admin.post('/products/:id/moderate', async (c) => {
  const a = requireAdmin(c);
  const { status, featured } = await body(c, z.object({ status: z.enum(['active', 'rejected', 'paused']).optional(), featured: z.boolean().optional() }));
  const p = await one<any>(`UPDATE products SET status=coalesce($2,status), is_featured=coalesce($3,is_featured), published_at = CASE WHEN $2='active' THEN coalesce(published_at, now()) ELSE published_at END WHERE id=$1 RETURNING id`, [c.req.param('id'), status ?? null, featured ?? null]);
  if (!p) throw notFound('Product');
  await audit('product.moderated', 'product', p.id, { status, featured }, { actorId: a.id, role: 'admin' });
  return c.json({ ok: true });
});

admin.post('/reviews/:id/moderate', async (c) => {
  const a = requireAdmin(c);
  const { status, note } = await body(c, z.object({ status: z.enum(['approved', 'rejected']), note: z.string().max(500).optional() }));
  const r = await one<any>(`UPDATE reviews SET status=$2, moderation_note=$3 WHERE id=$1 RETURNING id`, [c.req.param('id'), status, note ?? null]);
  if (!r) throw notFound('Review');
  await audit('review.moderated', 'review', r.id, { status }, { actorId: a.id, role: 'admin' });
  return c.json({ ok: true });
});

admin.post('/fulfillments/:id/status', async (c) => {
  const a = requireAdmin(c);
  const { to, note } = await body(c, z.object({ to: z.enum(FULFILLMENT_STATUSES), note: z.string().max(500).optional() }));
  await updateOrderStatus({ fulfillmentId: c.req.param('id'), to, actor: 'admin', actorUserId: a.id, note });
  return c.json({ ok: true });
});

admin.post('/orders/:id/refunds', async (c) => {
  const a = requireAdmin(c);
  const input = await body(c, z.object({ amount: z.number().int().min(1), depositPortion: z.number().int().min(0).default(0), fulfillmentId: z.string().uuid().optional(), reason: z.string().trim().min(3).max(500), idempotencyKey: z.string().min(8).max(100) }));
  if (input.depositPortion > input.amount) throw badRequest('invalid', 'Deposit portion exceeds amount');
  const r = await processRefund({ orderId: c.req.param('id'), fulfillmentId: input.fulfillmentId, amount: input.amount, depositPortion: input.depositPortion, reason: input.reason, idempotencyKey: `admin-${input.idempotencyKey}`, actor: 'admin', actorUserId: a.id });
  return c.json({ refund: r });
});

admin.post('/disputes/:id/resolve', async (c) => {
  const a = requireAdmin(c);
  const { status, resolution } = await body(c, z.object({ status: z.enum(['under_review', 'resolved', 'rejected']), resolution: z.string().max(2000).optional() }));
  await q(`UPDATE disputes SET status=$2, resolution=$3, resolved_at = CASE WHEN $2 IN ('resolved','rejected') THEN now() END WHERE id=$1`, [c.req.param('id'), status, resolution ?? null]);
  await audit('dispute.updated', 'dispute', c.req.param('id'), { status }, { actorId: a.id, role: 'admin' });
  return c.json({ ok: true });
});

// Catalogue reference data
admin.post('/categories', async (c) => {
  const i = await body(c, z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(2), description: z.string().optional(), imageUrl: z.string().optional(), icon: z.string().optional(), parentId: z.string().uuid().optional(), sortOrder: z.number().int().default(0) }));
  const r = await one<any>(`INSERT INTO categories(slug, name, description, image_url, icon, parent_id, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO UPDATE SET name=$2, description=$3, image_url=$4, icon=$5, parent_id=$6, sort_order=$7 RETURNING id`, [i.slug, i.name, i.description ?? null, i.imageUrl ?? null, i.icon ?? null, i.parentId ?? null, i.sortOrder]);
  return c.json({ id: r.id });
});
admin.post('/service-areas', async (c) => {
  const i = await body(c, z.object({ countryCode: z.string().length(2), name: z.string(), slug: z.string(), timezone: z.string(), lat: z.number(), lng: z.number(), radiusKm: z.number().positive() }));
  const r = await one<any>(`INSERT INTO service_areas(country_code, name, slug, timezone, center_lat, center_lng, radius_km) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [i.countryCode.toUpperCase(), i.name, i.slug, i.timezone, i.lat, i.lng, i.radiusKm]);
  return c.json({ id: r.id });
});
admin.post('/hotels', async (c) => {
  const i = await body(c, z.object({ serviceAreaId: z.string().uuid(), name: z.string(), slug: z.string(), kind: z.enum(['hotel', 'hostel', 'resort', 'apartment', 'other']), address: z.string(), lat: z.number().optional(), lng: z.number().optional(), googlePlaceId: z.string().optional(), isPartner: z.boolean().default(false) }));
  const r = await one<any>(`INSERT INTO hotels(service_area_id, name, slug, kind, address, lat, lng, google_place_id, is_partner, partner_since) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $9 THEN current_date END) RETURNING id`, [i.serviceAreaId, i.name, i.slug, i.kind, i.address, i.lat ?? null, i.lng ?? null, i.googlePlaceId ?? null, i.isPartner]);
  return c.json({ id: r.id });
});
admin.post('/discount-codes', async (c) => {
  const i = await body(c, z.object({ code: z.string().min(3).max(40), kind: z.enum(['percent', 'fixed']), value: z.number().int().positive(), minSubtotal: z.number().int().optional(), maxDiscount: z.number().int().optional(), maxRedemptions: z.number().int().optional(), perUserLimit: z.number().int().optional(), startsAt: z.string().optional(), endsAt: z.string().optional() }));
  const r = await one<any>(`INSERT INTO discount_codes(code, kind, value, min_subtotal, max_discount, max_redemptions, per_user_limit, starts_at, ends_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [i.code, i.kind, i.value, i.minSubtotal ?? null, i.maxDiscount ?? null, i.maxRedemptions ?? null, i.perUserLimit ?? null, i.startsAt ?? null, i.endsAt ?? null]);
  return c.json({ id: r.id });
});

admin.get('/analytics', async (c) => {
  const rows = await q<any>(`SELECT name, count(*)::int n FROM analytics_events WHERE created_at > now() - interval '30 days' GROUP BY name ORDER BY n DESC`);
  return c.json({ last30Days: rows });
});
