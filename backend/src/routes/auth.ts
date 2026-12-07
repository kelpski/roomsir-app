import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { signUpSchema, signInSchema, forgotSchema, resetSchema, changePasswordSchema } from '@roomsir/validation';
import { env, integrations } from '../env';
import { one, q, tx } from '../db';
import { body, badRequest, unauthorized, conflict } from '../lib/http';
import { hashPassword, verifyPassword, randomToken, sha256 } from '../lib/crypto';
import { createSession, destroySession, requireUser } from '../lib/auth';
import { rateLimit } from '../lib/ratelimit';
import { emailTo, appLink } from '../lib/notify';
import { audit } from '../lib/audit';
import { mergeGuestCart } from '../services/cart';

export const auth = new Hono();

export async function meDto(userId: string) {
  const u = await one<any>(
    `SELECT u.id, u.email, u.full_name, u.phone, u.avatar_url, u.email_verified_at, u.locale, u.currency, u.theme, u.marketing_opt_in, u.analytics_consent,
       u.password_hash IS NOT NULL AS has_password, u.created_at,
       ARRAY(SELECT role FROM user_roles r WHERE r.user_id=u.id) AS roles,
       ARRAY(SELECT provider FROM oauth_accounts o WHERE o.user_id=u.id) AS providers
       FROM users u WHERE u.id=$1`,
    [userId],
  );
  const vendors = await q<any>(
    `SELECT v.id, v.name, v.slug, v.status, v.logo_url, m.role FROM vendor_members m JOIN vendor_profiles v ON v.id=m.vendor_id WHERE m.user_id=$1 ORDER BY m.created_at`,
    [userId],
  );
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    phone: u.phone,
    avatarUrl: u.avatar_url,
    emailVerified: Boolean(u.email_verified_at),
    locale: u.locale,
    currency: u.currency,
    theme: u.theme,
    marketingOptIn: u.marketing_opt_in,
    analyticsConsent: u.analytics_consent,
    hasPassword: u.has_password,
    providers: u.providers,
    roles: u.roles,
    createdAt: u.created_at,
    vendors: vendors.map((v) => ({ id: v.id, name: v.name, slug: v.slug, status: v.status, logoUrl: v.logo_url, role: v.role })),
  };
}

async function sendVerification(userId: string, email: string) {
  const token = randomToken();
  await q(`INSERT INTO auth_tokens(user_id, kind, token_hash, expires_at) VALUES ($1,'verify_email',$2, now() + interval '48 hours')`, [userId, sha256(token)]);
  await emailTo(email, 'verify_email', {
    subject: 'Confirm your email for Roomsir',
    heading: 'Confirm your email',
    paragraphs: ['Tap the button below to confirm your email address. The link is valid for 48 hours.'],
    cta: { label: 'Confirm email', url: appLink(`/auth/verify?token=${token}`) },
    footnote: "If you didn't create a Roomsir account, you can ignore this email.",
  }, `verify:${sha256(token)}`);
}

auth.get('/me', async (c) => {
  const u = c.get('user');
  return c.json({ user: u ? await meDto(u.id) : null, integrations });
});

auth.post('/sign-up', rateLimit('signup', 10, 15 * 60_000), async (c) => {
  const input = await body(c, signUpSchema);
  const exists = await one('SELECT 1 FROM users WHERE email=$1', [input.email]);
  if (exists) throw conflict('email_taken', 'An account with this email already exists. Try signing in.');
  const hash = await hashPassword(input.password);
  const user = await tx(async (db) => {
    const u = await one<any>(`INSERT INTO users(email, password_hash, full_name, marketing_opt_in) VALUES ($1,$2,$3,$4) RETURNING id, email`, [input.email, hash, input.fullName, input.marketingOptIn ?? false], db);
    await q(`INSERT INTO user_roles(user_id, role) VALUES ($1,'customer')`, [u.id], db);
    await q(`INSERT INTO notification_preferences(user_id, email_marketing) VALUES ($1,$2)`, [u.id, input.marketingOptIn ?? false], db);
    await createSession(c, u.id, db);
    return u;
  });
  await mergeGuestCart(c, user.id);
  await sendVerification(user.id, user.email);
  await audit('user.signup', 'user', user.id, null, { c, actorId: user.id });
  return c.json({ user: await meDto(user.id) }, 201);
});

auth.post('/sign-in', rateLimit('signin', 20, 15 * 60_000), async (c) => {
  const input = await body(c, signInSchema);
  const u = await one<any>('SELECT id, password_hash FROM users WHERE email=$1 AND deleted_at IS NULL', [input.email]);
  // Always run the hash check to keep timing similar for unknown emails.
  const ok = await verifyPassword(input.password, u?.password_hash ?? 'scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
  if (!u || !ok) throw unauthorized('Email or password is incorrect.');
  await createSession(c, u.id);
  await mergeGuestCart(c, u.id);
  await audit('user.signin', 'user', u.id, null, { c, actorId: u.id });
  return c.json({ user: await meDto(u.id) });
});

auth.post('/sign-out', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

auth.post('/verify-email/request', rateLimit('verify', 5, 15 * 60_000), async (c) => {
  const u = requireUser(c);
  if (u.emailVerified) return c.json({ ok: true, alreadyVerified: true });
  await sendVerification(u.id, u.email);
  return c.json({ ok: true });
});

auth.post('/verify-email/confirm', async (c) => {
  const { token } = await c.req.json().catch(() => ({}));
  if (typeof token !== 'string') throw badRequest('invalid_token', 'Invalid link.');
  const t = await one<any>(`UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1 AND kind='verify_email' AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha256(token)]);
  if (!t) throw badRequest('invalid_token', 'This link is invalid or has expired. Request a new one from your account.');
  await q('UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id=$1', [t.user_id]);
  return c.json({ ok: true });
});

auth.post('/forgot-password', rateLimit('forgot', 5, 15 * 60_000), async (c) => {
  const { email } = await body(c, forgotSchema);
  const u = await one<any>('SELECT id FROM users WHERE email=$1 AND deleted_at IS NULL', [email]);
  if (u) {
    const token = randomToken();
    await q(`INSERT INTO auth_tokens(user_id, kind, token_hash, expires_at) VALUES ($1,'reset_password',$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    await emailTo(email, 'reset_password', {
      subject: 'Reset your Roomsir password',
      heading: 'Reset your password',
      paragraphs: ['Use the button below to choose a new password. The link is valid for 1 hour.'],
      cta: { label: 'Choose a new password', url: appLink(`/auth/reset?token=${token}`) },
      footnote: "If you didn't request this, you can ignore this email — your password stays the same.",
    }, `reset:${sha256(token)}`);
  }
  // Same response whether or not the account exists.
  return c.json({ ok: true });
});

auth.post('/reset-password', rateLimit('reset', 10, 15 * 60_000), async (c) => {
  const input = await body(c, resetSchema);
  const t = await one<any>(`UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1 AND kind='reset_password' AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha256(input.token)]);
  if (!t) throw badRequest('invalid_token', 'This link is invalid or has expired.');
  await q('UPDATE users SET password_hash=$2, email_verified_at=coalesce(email_verified_at, now()) WHERE id=$1', [t.user_id, await hashPassword(input.password)]);
  await q('DELETE FROM sessions WHERE user_id=$1', [t.user_id]);
  await createSession(c, t.user_id);
  await audit('user.password_reset', 'user', t.user_id, null, { c, actorId: t.user_id });
  return c.json({ ok: true });
});

auth.post('/change-password', rateLimit('changepw', 10, 15 * 60_000), async (c) => {
  const u = requireUser(c);
  const input = await body(c, changePasswordSchema);
  const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [u.id]);
  if (row.password_hash && !(await verifyPassword(input.currentPassword, row.password_hash))) throw badRequest('wrong_password', 'Your current password is incorrect.', { fields: { currentPassword: 'Incorrect password' } });
  await q('UPDATE users SET password_hash=$2 WHERE id=$1', [u.id, await hashPassword(input.newPassword)]);
  await q('DELETE FROM sessions WHERE user_id=$1 AND id <> $2', [u.id, u.sessionId]);
  await audit('user.password_changed', 'user', u.id, null, { c });
  return c.json({ ok: true });
});

auth.get('/sessions', async (c) => {
  const u = requireUser(c);
  const rows = await q<any>('SELECT id, user_agent, created_at, last_seen_at FROM sessions WHERE user_id=$1 AND expires_at > now() ORDER BY last_seen_at DESC', [u.id]);
  return c.json({ sessions: rows.map((r) => ({ id: r.id, userAgent: r.user_agent, createdAt: r.created_at, lastSeenAt: r.last_seen_at, current: r.id === u.sessionId })) });
});
auth.delete('/sessions/:id', async (c) => {
  const u = requireUser(c);
  await q('DELETE FROM sessions WHERE id=$1 AND user_id=$2', [c.req.param('id'), u.id]);
  return c.json({ ok: true });
});

// ── Google OAuth (authorization code flow). Disabled unless configured. ──
auth.get('/google/start', async (c) => {
  if (!integrations.googleAuth) throw badRequest('not_configured', 'Google sign-in is not configured.');
  const state = randomToken(16);
  setCookie(c, 'rs_oauth_state', state, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 600, secure: env.NODE_ENV === 'production' });
  const redirect = c.req.query('redirect') ?? '/';
  setCookie(c, 'rs_oauth_redirect', redirect.startsWith('/') ? redirect : '/', { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 600 });
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${env.API_PUBLIC_URL}/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

auth.get('/google/callback', async (c) => {
  if (!integrations.googleAuth) throw badRequest('not_configured', 'Google sign-in is not configured.');
  const state = getCookie(c, 'rs_oauth_state');
  deleteCookie(c, 'rs_oauth_state', { path: '/' });
  if (!state || state !== c.req.query('state')) return c.redirect(`${env.APP_URL}/auth/sign-in?error=oauth_state`);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: c.req.query('code') ?? '', client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${env.API_PUBLIC_URL}/auth/google/callback`, grant_type: 'authorization_code' }),
  });
  if (!tokenRes.ok) return c.redirect(`${env.APP_URL}/auth/sign-in?error=oauth`);
  const tokens: any = await tokenRes.json();
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  const info: any = await infoRes.json();
  if (!info?.sub || !info.email || !info.email_verified) return c.redirect(`${env.APP_URL}/auth/sign-in?error=oauth_email`);
  const userId = await tx(async (db) => {
    const linked = await one<any>(`SELECT user_id FROM oauth_accounts WHERE provider='google' AND provider_user_id=$1`, [info.sub], db);
    if (linked) return linked.user_id as string;
    let u = await one<any>('SELECT id FROM users WHERE email=$1 AND deleted_at IS NULL', [info.email], db);
    if (!u) {
      u = await one<any>(`INSERT INTO users(email, full_name, email_verified_at, avatar_url) VALUES ($1,$2,now(),$3) RETURNING id`, [info.email, info.name ?? '', info.picture ?? null], db);
      await q(`INSERT INTO user_roles(user_id, role) VALUES ($1,'customer')`, [u.id], db);
      await q(`INSERT INTO notification_preferences(user_id) VALUES ($1)`, [u.id], db);
    }
    await q(`INSERT INTO oauth_accounts(user_id, provider, provider_user_id) VALUES ($1,'google',$2)`, [u.id, info.sub], db);
    await q('UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id=$1', [u.id], db);
    return u.id as string;
  });
  await createSession(c, userId);
  await mergeGuestCart(c, userId);
  const redirect = getCookie(c, 'rs_oauth_redirect') ?? '/';
  return c.redirect(`${env.APP_URL}${redirect}`);
});
