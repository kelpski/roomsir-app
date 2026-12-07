import { addDaysIso, todayInZone } from '@roomsir/validation';
import { createApp } from '../src/app';
import { pool, one, q } from '../src/db';
import { migrate } from '../src/db/migrate';
import { hashPassword } from '../src/lib/crypto';

export const app = createApp();
const ORIGIN = 'http://localhost:5173';

export class Client {
  cookies = new Map<string, string>();
  vendorId: string | null = null;
  async req(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { origin: ORIGIN };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (this.vendorId) headers['x-vendor-id'] = this.vendorId;
    const res = await app.request(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const [pair] = sc.split(';');
      const [k, v] = pair.split('=');
      if (/Max-Age=0|expires=Thu, 01 Jan 1970/i.test(sc) || v === '') this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, body: json };
  }
  get = (p: string) => this.req('GET', p);
  post = (p: string, b: unknown = {}) => this.req('POST', p, b);
  put = (p: string, b: unknown = {}) => this.req('PUT', p, b);
  patch = (p: string, b: unknown = {}) => this.req('PATCH', p, b);
  del = (p: string) => this.req('DELETE', p);
}

export async function resetDb() {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(false);
}

export async function fixtures() {
  await q(`INSERT INTO countries(code, name, currency, tax_rate_bps) VALUES ('LV','Latvia','EUR',2100)`);
  const area = await one<any>(`INSERT INTO service_areas(country_code, name, slug, timezone, center_lat, center_lng, radius_km) VALUES ('LV','Riga','riga','Europe/Riga',56.95,24.1,15) RETURNING *`);
  const other = await one<any>(`INSERT INTO service_areas(country_code, name, slug, timezone, center_lat, center_lng, radius_km) VALUES ('LV','Jurmala','jurmala','Europe/Riga',56.97,23.77,8) RETURNING *`);
  const cat = await one<any>(`INSERT INTO categories(slug, name) VALUES ('gaming','Gaming') RETURNING *`);
  const pw = await hashPassword('password-123');
  const mk = async (email: string, roles: string[]) => {
    const u = await one<any>(`INSERT INTO users(email, password_hash, full_name, email_verified_at) VALUES ($1,$2,$3,now()) RETURNING id`, [email, pw, email.split('@')[0]]);
    for (const r of roles) await q('INSERT INTO user_roles VALUES ($1,$2)', [u.id, r]);
    return u.id as string;
  };
  const vendorUserA = await mk('va@test.dev', ['customer', 'vendor']);
  const vendorUserB = await mk('vb@test.dev', ['customer', 'vendor']);
  await mk('alice@test.dev', ['customer']);
  await mk('bob@test.dev', ['customer']);
  await mk('admin@test.dev', ['customer', 'admin']);
  const mkVendor = async (name: string, owner: string) => {
    const v = await one<any>(`INSERT INTO vendor_profiles(name, slug, legal_name, status, country_code) VALUES ($1,$2,$1,'approved','LV') RETURNING id`, [name, name.toLowerCase()]);
    await q(`INSERT INTO vendor_members VALUES ($1,$2,'owner')`, [v.id, owner]);
    await q(`INSERT INTO vendor_service_areas VALUES ($1,$2)`, [v.id, area.id]);
    return v.id as string;
  };
  const vendorA = await mkVendor('VendorA', vendorUserA);
  const vendorB = await mkVendor('VendorB', vendorUserB);
  const mkProduct = async (vendorId: string, slug: string, qty: number, opts: Partial<{ daily: number; deposit: number; fee: number; confirm: boolean }> = {}) => {
    const p = await one<any>(
      `INSERT INTO products(vendor_id, slug, name, description, status, daily_price, deposit_amount, delivery_fee, total_quantity, lead_days, requires_vendor_confirmation)
       VALUES ($1,$2,$2,'A test product description long enough','active',$3,$4,$5,$6,0,$7) RETURNING id`,
      [vendorId, slug, opts.daily ?? 1000, opts.deposit ?? 0, opts.fee ?? 0, qty, opts.confirm ?? true],
    );
    await q('INSERT INTO product_service_areas VALUES ($1,$2)', [p.id, area.id]);
    await q('INSERT INTO product_categories VALUES ($1,$2)', [p.id, cat.id]);
    return p.id as string;
  };
  const single = await mkProduct(vendorA, 'console', 1, { deposit: 5000, fee: 300 });
  const multi = await mkProduct(vendorA, 'speaker', 5);
  const bProduct = await mkProduct(vendorB, 'camera', 2, { daily: 2000 });
  const today = todayInZone('Europe/Riga');
  return { area, other, cat, vendorA, vendorB, single, multi, bProduct, today, tomorrow: addDaysIso(today, 1), d: (n: number) => addDaysIso(today, n) };
}

export async function signIn(email: string) {
  const c = new Client();
  const r = await c.post('/auth/sign-in', { email, password: 'password-123' });
  if (r.status !== 200) throw new Error(`sign-in failed ${JSON.stringify(r.body)}`);
  return c;
}

export function checkoutBody(areaId: string, total: number, key = `key-${Math.random().toString(36).slice(2)}`) {
  return {
    customer: { fullName: 'Alice Test', email: 'alice@test.dev', phone: '+371 2000 0000' },
    delivery: { serviceAreaId: areaId, address: 'Brivibas iela 1, Riga', roomNumber: '204' },
    consents: { terms: true, cancellationPolicy: true },
    idempotencyKey: key,
    expectedTotal: total,
  };
}

export async function buy(c: Client, f: Awaited<ReturnType<typeof fixtures>>, productId: string, start: string, end: string, quantity = 1) {
  const add = await c.post('/cart/items', { productId, quantity, startDate: start, endDate: end, serviceAreaId: f.area.id });
  if (add.status !== 201) return { add };
  const cart = await c.get('/cart');
  const session = await c.post('/checkout/session', checkoutBody(f.area.id, cart.body.quote.total));
  if (session.status !== 200) return { add, session };
  const access = new URL(session.body.redirectUrl).searchParams.get('access');
  const pay = await c.post(`/checkout/test-payment/${session.body.orderId}${access ? `?access=${access}` : ''}`);
  return { add, session, pay, orderId: session.body.orderId as string };
}
