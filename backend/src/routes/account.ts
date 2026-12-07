import { Hono } from 'hono';
import { z } from 'zod';
import { phone } from '@roomsir/validation';
import { one, q } from '../db';
import { body, badRequest, notFound } from '../lib/http';
import { requireUser, destroySession } from '../lib/auth';
import { verifyPassword } from '../lib/crypto';
import { audit } from '../lib/audit';
import { deleteAccount } from '../services/account';
import { meDto } from './auth';

export const account = new Hono();

account.patch('/profile', async (c) => {
  const u = requireUser(c);
  const input = await body(
    c,
    z.object({
      fullName: z.string().trim().min(1).max(120).optional(),
      phone: phone.nullable().optional().or(z.literal('')),
      avatarFileId: z.string().uuid().nullable().optional(),
      locale: z.enum(['en']).optional(),
      currency: z.enum(['EUR', 'USD', 'GBP']).optional(),
      theme: z.enum(['system', 'light', 'dark']).optional(),
      marketingOptIn: z.boolean().optional(),
    }),
  );
  let avatarUrl: string | null | undefined;
  if (input.avatarFileId !== undefined) {
    if (input.avatarFileId === null) avatarUrl = null;
    else {
      const f = await one<any>(`SELECT path FROM files WHERE id=$1 AND owner_user_id=$2 AND kind='avatar'`, [input.avatarFileId, u.id]);
      if (!f) throw badRequest('invalid_file', 'Invalid image');
      avatarUrl = `/uploads/${f.path}`;
    }
  }
  await q(
    `UPDATE users SET full_name=coalesce($2, full_name), phone=CASE WHEN $3::boolean THEN $4 ELSE phone END,
       avatar_url=CASE WHEN $5::boolean THEN $6 ELSE avatar_url END, locale=coalesce($7, locale), currency=coalesce($8, currency),
       theme=coalesce($9, theme), marketing_opt_in=coalesce($10, marketing_opt_in) WHERE id=$1`,
    [u.id, input.fullName ?? null, input.phone !== undefined, input.phone || null, avatarUrl !== undefined, avatarUrl ?? null, input.locale ?? null, input.currency ?? null, input.theme ?? null, input.marketingOptIn ?? null],
  );
  if (input.marketingOptIn !== undefined) {
    await q(`INSERT INTO notification_preferences(user_id, email_marketing) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET email_marketing=$2, updated_at=now()`, [u.id, input.marketingOptIn]);
    await q(`INSERT INTO consent_records(user_id, kind, granted) VALUES ($1,'marketing_email',$2)`, [u.id, input.marketingOptIn]);
  }
  return c.json({ user: await meDto(u.id) });
});

account.get('/notification-preferences', async (c) => {
  const u = requireUser(c);
  const p = (await one<any>('SELECT * FROM notification_preferences WHERE user_id=$1', [u.id])) ?? {};
  return c.json({
    preferences: { emailOrders: p.email_orders ?? true, emailReminders: p.email_reminders ?? true, emailMarketing: p.email_marketing ?? false, emailVendor: p.email_vendor ?? true, pushEnabled: p.push_enabled ?? false },
    pushAvailable: false,
  });
});
account.put('/notification-preferences', async (c) => {
  const u = requireUser(c);
  const p = await body(c, z.object({ emailOrders: z.boolean(), emailReminders: z.boolean(), emailMarketing: z.boolean(), emailVendor: z.boolean() }));
  await q(
    `INSERT INTO notification_preferences(user_id, email_orders, email_reminders, email_marketing, email_vendor) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (user_id) DO UPDATE SET email_orders=$2, email_reminders=$3, email_marketing=$4, email_vendor=$5, updated_at=now()`,
    [u.id, p.emailOrders, p.emailReminders, p.emailMarketing, p.emailVendor],
  );
  await q('UPDATE users SET marketing_opt_in=$2 WHERE id=$1', [u.id, p.emailMarketing]);
  return c.json({ ok: true });
});

// Saved addresses & accommodations
const placeSchema = z.object({
  kind: z.enum(['address', 'accommodation']),
  label: z.string().trim().min(1).max(80),
  serviceAreaId: z.string().uuid().nullable().optional(),
  hotelId: z.string().uuid().nullable().optional(),
  address: z.string().trim().min(3).max(400),
  roomNumber: z.string().trim().max(40).nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});
const placeDto = (p: any) => ({ id: p.id, kind: p.kind, label: p.label, serviceAreaId: p.service_area_id, serviceAreaName: p.area_name, hotelId: p.hotel_id, hotelName: p.hotel_name, address: p.address, roomNumber: p.room_number, lat: p.lat, lng: p.lng });
account.get('/places', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>(`SELECT s.*, a.name area_name, h.name hotel_name FROM saved_places s LEFT JOIN service_areas a ON a.id=s.service_area_id LEFT JOIN hotels h ON h.id=s.hotel_id WHERE s.user_id=$1 ORDER BY s.created_at DESC`, [u.id]);
  return c.json({ places: rows.map(placeDto) });
});
account.post('/places', async (c) => {
  const u = requireUser(c);
  const p = await body(c, placeSchema);
  const count = await one<any>('SELECT count(*)::int n FROM saved_places WHERE user_id=$1', [u.id]);
  if (count.n >= 20) throw badRequest('limit', 'You can save up to 20 places.');
  const row = await one<any>(
    `INSERT INTO saved_places(user_id, kind, label, service_area_id, hotel_id, address, room_number, lat, lng) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [u.id, p.kind, p.label, p.serviceAreaId ?? null, p.hotelId ?? null, p.address, p.roomNumber ?? null, p.lat ?? null, p.lng ?? null],
  );
  return c.json({ place: placeDto(row) }, 201);
});
account.delete('/places/:id', async (c) => {
  const u = requireUser(c);
  await q('DELETE FROM saved_places WHERE id=$1 AND user_id=$2', [c.req.param('id'), u.id]);
  return c.json({ ok: true });
});

// Notifications (customer or vendor audience)
account.get('/notifications', async (c) => {
  const u = requireUser(c);
  const audience = c.req.query('audience') === 'vendor' ? 'vendor' : 'customer';
  const rows = await q<any>(`SELECT * FROM notifications WHERE user_id=$1 AND audience=$2 ORDER BY created_at DESC LIMIT 100`, [u.id, audience]);
  const unread = await q<any>(`SELECT audience, count(*)::int n FROM notifications WHERE user_id=$1 AND read_at IS NULL GROUP BY audience`, [u.id]);
  return c.json({
    notifications: rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, readAt: n.read_at, createdAt: n.created_at })),
    unread: Object.fromEntries(unread.map((x) => [x.audience, x.n])),
  });
});
account.get('/notifications/unread', async (c) => {
  const u = c.get('user');
  if (!u) return c.json({ customer: 0, vendor: 0 });
  const rows = await q<any>(`SELECT audience, count(*)::int n FROM notifications WHERE user_id=$1 AND read_at IS NULL GROUP BY audience`, [u.id]);
  const m = Object.fromEntries(rows.map((r) => [r.audience, r.n]));
  return c.json({ customer: m.customer ?? 0, vendor: m.vendor ?? 0 });
});
account.post('/notifications/read', async (c) => {
  const u = requireUser(c);
  const { ids, audience } = await body(c, z.object({ ids: z.array(z.string().uuid()).max(200).optional(), audience: z.enum(['customer', 'vendor']).optional() }));
  if (ids?.length) await q('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND id = ANY($2::uuid[]) AND read_at IS NULL', [u.id, ids]);
  else await q('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND audience=$2 AND read_at IS NULL', [u.id, audience ?? 'customer']);
  return c.json({ ok: true });
});

// Receipts: payments of the user's orders
account.get('/receipts', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>(
    `SELECT p.id, p.kind, p.provider, p.amount, p.currency, p.status, p.receipt_url, p.created_at, o.id AS order_id, o.number
       FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.user_id=$1 ORDER BY p.created_at DESC`,
    [u.id],
  );
  return c.json({ receipts: rows.map((r) => ({ id: r.id, kind: r.kind, provider: r.provider, amount: r.amount, currency: r.currency, status: r.status, receiptUrl: r.receipt_url, createdAt: r.created_at, orderId: r.order_id, orderNumber: r.number })) });
});

// Privacy: consent + data export
account.post('/consent', async (c) => {
  const { analytics } = await body(c, z.object({ analytics: z.boolean() }));
  const u = c.get('user');
  if (u) await q('UPDATE users SET analytics_consent=$2 WHERE id=$1', [u.id, analytics]);
  await q(`INSERT INTO consent_records(user_id, anon_id, kind, granted, ip) VALUES ($1,$2,'analytics',$3,NULL)`, [u?.id ?? null, c.req.header('x-anon-id')?.slice(0, 64) ?? null, analytics]);
  return c.json({ ok: true });
});

account.get('/export', async (c) => {
  const u = requireUser(c);
  const data = {
    profile: await meDto(u.id),
    places: await q('SELECT kind, label, address, room_number, created_at FROM saved_places WHERE user_id=$1', [u.id]),
    favorites: await q('SELECT p.name, f.created_at FROM favorites f JOIN products p ON p.id=f.product_id WHERE f.user_id=$1', [u.id]),
    orders: await q('SELECT number, created_at, payment_status, total, currency, start_date, end_date, delivery_address FROM orders WHERE user_id=$1', [u.id]),
    reviews: await q('SELECT rating, title, body, created_at FROM reviews WHERE user_id=$1', [u.id]),
    consents: await q('SELECT kind, granted, created_at FROM consent_records WHERE user_id=$1', [u.id]),
  };
  c.header('Content-Disposition', 'attachment; filename="roomsir-data-export.json"');
  return c.json(data);
});

account.post('/delete', async (c) => {
  const u = requireUser(c);
  const { password, confirm } = await body(c, z.object({ password: z.string().max(200).optional(), confirm: z.literal('DELETE') }));
  const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [u.id]);
  if (!row) throw notFound('User');
  if (row.password_hash && !(await verifyPassword(password ?? '', row.password_hash))) throw badRequest('wrong_password', 'Password is incorrect.', { fields: { password: 'Incorrect password' } });
  await deleteAccount(u.id);
  await destroySession(c);
  await audit('account.delete_requested', 'user', u.id, null, { c, actorId: null });
  return c.json({ ok: true });
});
