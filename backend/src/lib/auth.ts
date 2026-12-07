import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { env } from '../env';
import { one, q, type Db, pool } from '../db';
import { randomToken, sha256 } from './crypto';
import { forbidden, unauthorized } from './http';

export const SESSION_COOKIE = 'rs_session';
export const GUEST_COOKIE = 'rs_guest';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
  roles: string[];
  sessionId: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser | null;
  }
}

const cookieOpts = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
  sameSite: 'Lax' as const,
  path: '/',
});

export async function createSession(c: Context, userId: string, db: Db = pool) {
  const token = randomToken();
  const expires = new Date(Date.now() + env.SESSION_DAYS * 86_400_000);
  await q(
    'INSERT INTO sessions(user_id, token_hash, user_agent, ip, expires_at) VALUES ($1,$2,$3,$4,$5)',
    [userId, sha256(token), c.req.header('user-agent')?.slice(0, 300) ?? null, c.req.header('x-forwarded-for') ?? null, expires],
    db,
  );
  setCookie(c, SESSION_COOKIE, token, { ...cookieOpts(), expires });
}

export async function destroySession(c: Context) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await q('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/** Loads the user (if any) for every request. Never trusts client-supplied identity. */
export const loadUser: MiddlewareHandler = async (c, next) => {
  c.set('user', null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const row = await one<any>(
      `UPDATE sessions s SET last_seen_at = now()
         FROM users u
        WHERE s.token_hash = $1 AND s.expires_at > now() AND u.id = s.user_id AND u.deleted_at IS NULL
        RETURNING s.id AS session_id, u.id, u.email, u.full_name, u.email_verified_at,
          ARRAY(SELECT role FROM user_roles r WHERE r.user_id = u.id) AS roles`,
      [sha256(token)],
    );
    if (row) {
      c.set('user', {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        emailVerified: Boolean(row.email_verified_at),
        roles: row.roles,
        sessionId: row.session_id,
      });
    }
  }
  await next();
};

export function requireUser(c: Context): AuthUser {
  const u = c.get('user');
  if (!u) throw unauthorized();
  return u;
}

export function requireAdmin(c: Context): AuthUser {
  const u = requireUser(c);
  if (!u.roles.includes('admin')) throw forbidden();
  return u;
}

/** Guest identity for carts (httpOnly random token, stored hashed). */
export function guestToken(c: Context, create: boolean): string | null {
  let t = getCookie(c, GUEST_COOKIE) ?? null;
  if (!t && create) {
    t = randomToken(24);
    setCookie(c, GUEST_COOKIE, t, { ...cookieOpts(), maxAge: 60 * 60 * 24 * 60 });
  }
  return t;
}

export interface VendorContext {
  vendorId: string;
  role: 'owner' | 'manager' | 'staff';
  status: string;
}

/**
 * Tenant isolation for vendor mode: the vendor id comes from the X-Vendor-Id
 * header but membership is always verified in the database.
 */
export async function requireVendor(c: Context, opts: { roles?: VendorContext['role'][]; approved?: boolean } = {}): Promise<VendorContext> {
  const u = requireUser(c);
  const requested = c.req.header('x-vendor-id') || null;
  const row = await one<any>(
    `SELECT m.vendor_id, m.role, v.status FROM vendor_members m JOIN vendor_profiles v ON v.id = m.vendor_id
      WHERE m.user_id = $1 AND ($2::uuid IS NULL OR m.vendor_id = $2::uuid)
      ORDER BY (m.role = 'owner') DESC, m.created_at LIMIT 1`,
    [u.id, requested],
  );
  if (!row) throw forbidden('You are not a member of this vendor account.');
  if (opts.roles && !opts.roles.includes(row.role)) throw forbidden('Your team role does not allow this action.');
  if (opts.approved !== false && row.status !== 'approved') throw forbidden('This vendor account is not approved yet.');
  return { vendorId: row.vendor_id, role: row.role, status: row.status };
}
