import { env } from '../env';
import { one, q, type Db, pool } from '../db';
import { enqueue } from './jobs';
import type { EmailContent } from './email';

export type EmailCategory = 'orders' | 'reminders' | 'vendor' | 'account';

interface NotifyInput {
  userId: string;
  kind: string;
  title: string;
  body?: string;
  link?: string;
  audience?: 'customer' | 'vendor';
  vendorId?: string | null;
  dedupeKey: string;
  email?: { category: EmailCategory; template: string; content: EmailContent } | null;
  db?: Db;
}

/**
 * Creates an in-app notification and (subject to preferences) an email job.
 * The dedupe key makes the whole call idempotent.
 */
export async function notify(n: NotifyInput) {
  const db = n.db ?? pool;
  const inserted = await one<any>(
    `INSERT INTO notifications(user_id, audience, vendor_id, kind, title, body, link, dedupe_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [n.userId, n.audience ?? 'customer', n.vendorId ?? null, n.kind, n.title, n.body ?? null, n.link ?? null, n.dedupeKey],
    db,
  );
  if (!inserted || !n.email) return;
  const u = await one<any>(
    `SELECT u.email, coalesce(p.email_orders,true) eo, coalesce(p.email_reminders,true) er, coalesce(p.email_vendor,true) ev
       FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1 AND u.deleted_at IS NULL`,
    [n.userId],
    db,
  );
  if (!u?.email) return;
  const allowed = n.email.category === 'account' || (n.email.category === 'orders' && u.eo) || (n.email.category === 'reminders' && u.er) || (n.email.category === 'vendor' && u.ev);
  if (!allowed) return;
  await enqueue('email', { to: u.email, template: n.email.template, content: n.email.content }, { dedupeKey: `email:${n.dedupeKey}`, db });
}

/** Direct email (e.g. guest customers, auth emails) — idempotent by key. */
export async function emailTo(to: string, template: string, content: EmailContent, dedupeKey: string, db: Db = pool) {
  await enqueue('email', { to, template, content }, { dedupeKey: `email:${dedupeKey}`, db });
}

export async function notifyVendorTeam(vendorId: string, n: Omit<NotifyInput, 'userId' | 'audience' | 'vendorId' | 'dedupeKey'> & { dedupeKey: string }) {
  const members = await q<any>(`SELECT user_id FROM vendor_members WHERE vendor_id=$1 AND role IN ('owner','manager')`, [vendorId], n.db ?? pool);
  for (const m of members) {
    await notify({ ...n, userId: m.user_id, audience: 'vendor', vendorId, dedupeKey: `${n.dedupeKey}:${m.user_id}` });
  }
}

export const appLink = (path: string) => `${env.APP_URL}${path}`;
