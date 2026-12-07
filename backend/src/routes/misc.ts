import { Hono } from 'hono';
import { z } from 'zod';
import { one, q } from '../db';
import { body, notFound } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { recordEvent, ANALYTICS_EVENTS } from '../services/analytics';

export const misc = new Hono();

misc.get('/legal', async (c) => {
  const rows = await q<any>('SELECT slug, title, version, is_reviewed, updated_at FROM legal_documents ORDER BY title');
  return c.json({ documents: rows.map((d) => ({ slug: d.slug, title: d.title, version: d.version, isReviewed: d.is_reviewed, updatedAt: d.updated_at })) });
});
misc.get('/legal/:slug', async (c) => {
  const d = await one<any>('SELECT * FROM legal_documents WHERE slug=$1', [c.req.param('slug')]);
  if (!d) throw notFound('Document');
  return c.json({ document: { slug: d.slug, title: d.title, version: d.version, body: d.body_md, isReviewed: d.is_reviewed, updatedAt: d.updated_at } });
});

/** recordAnalyticsEvent — the client only calls this after analytics consent. */
misc.post('/analytics', rateLimit('analytics', 240, 60_000), async (c) => {
  if (c.req.header('x-analytics-consent') !== 'granted') return c.json({ stored: false });
  const input = await body(c, z.object({ name: z.enum(ANALYTICS_EVENTS), props: z.record(z.unknown()).default({}), anonId: z.string().max(64).optional() }));
  if (['booking_completed', 'repeat_booking', 'checkout_started', 'checkout_abandoned', 'vendor_application', 'vendor_product_published'].includes(input.name)) return c.json({ stored: false }); // server-side only
  await recordEvent(input.name, input.props, c.get('user')?.id ?? null, undefined, input.anonId ?? null);
  return c.json({ stored: true });
});
