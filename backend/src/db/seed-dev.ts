/**
 * Development seed. Creates reference data (countries, cities, categories,
 * legal drafts) and a clearly-labelled DEMO vendor with demo products so the
 * marketplace can be exercised locally. It creates NO reviews, ratings,
 * bookings or popularity data. Refuses to run in production.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { env } from '../env';
import { one, q, pool } from '../db';
import { migrate } from './migrate';
import { hashPassword } from '../lib/crypto';
import { storeImage } from '../lib/images';
import { LEGAL_DOCUMENTS } from './legal-drafts';

if (env.NODE_ENV === 'production') throw new Error('Refusing to seed demo data in production.');

const require = createRequire(import.meta.url);
const lucideDir = join(dirname(require.resolve('lucide-react', { paths: [new URL('../../../apps/marketplace', import.meta.url).pathname] })), '..', 'esm', 'icons');

function iconNodes(name: string): [string, Record<string, string>][] {
  const src = readFileSync(join(lucideDir, `${name}.js`), 'utf8');
  const start = src.indexOf('[', src.indexOf('createLucideIcon('));
  const end = src.lastIndexOf(']);');
  return new Function(`return ${src.slice(start, end + 1)}`)();
}

const PALETTES = [
  ['#e6efec', '#cfe3dd', '#123f3c'],
  ['#f3ede2', '#e6dac6', '#123f3c'],
  ['#e9eef3', '#d5e0ea', '#1b3a4f'],
  ['#efeae6', '#e2d6cd', '#3d2f2a'],
  ['#e8f1ee', '#c9e3da', '#0d2e2c'],
];

/** Renders a clean studio-style placeholder illustration for a demo product. */
async function demoImage(icon: string, i: number, variant = 0): Promise<Buffer> {
  const [a, b, ink] = PALETTES[(i + variant) % PALETTES.length];
  const nodes = iconNodes(icon)
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  const scale = variant === 0 ? 20 : 15;
  const off = 600 - 12 * scale;
  const offY = 470 - 12 * scale;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
    <defs><radialGradient id="g" cx="${variant ? '30%' : '50%'}" cy="35%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>
    <filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter></defs>
    <rect width="1200" height="1200" fill="url(#g)"/>
    <ellipse cx="600" cy="${offY + 24 * scale + 40}" rx="${8 * scale}" ry="${1.1 * scale}" fill="${ink}" opacity=".18" filter="url(#s)"/>
    <g transform="translate(${off} ${offY}) scale(${scale})" fill="none" stroke="${ink}" stroke-width="${variant ? 1.1 : 1}" stroke-linecap="round" stroke-linejoin="round">${nodes}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

const CATEGORIES = [
  ['technology', 'Technology & electronics', 'Laptops, tablets, chargers and screens for work on the road.', 'laptop'],
  ['gaming', 'Gaming & entertainment', 'Consoles, projectors and speakers for nights in.', 'gamepad-2'],
  ['sports', 'Sports & fitness', 'Bikes, yoga gear and equipment to stay active.', 'bike'],
  ['photography', 'Photography & cameras', 'Cameras, lenses and action cams for your trip.', 'camera'],
  ['baby-family', 'Baby & family', 'Strollers, cots and car seats so families pack less.', 'baby'],
  ['travel-essentials', 'Travel essentials', 'Adapters, power banks and the things you forgot.', 'plug'],
  ['outdoor', 'Outdoor equipment', 'Beach, hiking and picnic gear.', 'tent'],
  ['beauty-care', 'Beauty & personal care', 'Hair tools and grooming essentials.', 'sparkles'],
  ['lifestyle', 'Lifestyle accessories', 'Little luxuries that make a stay feel like home.', 'coffee'],
  ['everyday', 'Everyday necessities', 'Practical items for longer stays.', 'shopping-basket'],
  ['other', 'Other rentals', 'Everything else our vendors offer.', 'package'],
] as const;

const PRODUCTS: { name: string; cats: string[]; icon: string; daily: number; first?: number; addl?: number; weekly?: number; deposit?: number; fee?: number; qty: number; cond: string; tags: string[]; min?: number; desc: string; specs: [string, string][] }[] = [
  { name: 'Nintendo Switch OLED with two controllers', cats: ['gaming'], icon: 'gamepad-2', daily: 1400, first: 1800, addl: 1100, weekly: 6900, deposit: 10000, fee: 500, qty: 4, cond: 'like_new', tags: ['family', 'nights-in'], desc: 'Handheld and TV console with two Joy-Con controllers, dock, HDMI cable and charger. Ideal for rainy days in the hotel room or entertaining the kids.', specs: [['Includes', 'Console, dock, 2 Joy-Con, charger, HDMI'], ['Storage', '64 GB'], ['Games', 'Bring your own account or ask the vendor']] },
  { name: 'Portable 4K mini projector', cats: ['gaming', 'technology'], icon: 'projector', daily: 1600, first: 2000, addl: 1200, deposit: 12000, fee: 500, qty: 3, cond: 'very_good', tags: ['movie-night'], desc: 'Compact projector that turns any hotel wall into a cinema. Built-in speaker, HDMI and USB-C input, plus a tripod.', specs: [['Brightness', '600 ANSI lumens'], ['Inputs', 'HDMI, USB-C, Wi-Fi casting'], ['Includes', 'Tripod, remote, cables']] },
  { name: 'Bluetooth party speaker', cats: ['gaming', 'outdoor'], icon: 'speaker', daily: 900, deposit: 5000, fee: 300, qty: 5, cond: 'very_good', tags: ['beach', 'waterproof'], desc: 'Waterproof (IP67) speaker with 20 hours of battery life. Great for beach days and terrace evenings.', specs: [['Battery', 'Up to 20 h'], ['Rating', 'IP67 waterproof']] },
  { name: 'MacBook Air 13" (M2)', cats: ['technology'], icon: 'laptop', daily: 2500, first: 3000, addl: 2000, weekly: 12000, deposit: 30000, fee: 500, qty: 3, cond: 'like_new', tags: ['remote-work'], min: 2, desc: 'Lightweight laptop for remote work, wiped and reset between rentals. Comes with a USB-C charger and a protective sleeve.', specs: [['Chip', 'Apple M2'], ['Memory', '8 GB'], ['Storage', '256 GB'], ['Keyboard', 'English (international)']] },
  { name: '27" 4K USB-C monitor', cats: ['technology'], icon: 'monitor', daily: 1200, weekly: 5500, deposit: 10000, fee: 700, qty: 4, cond: 'very_good', tags: ['remote-work'], desc: 'Turn a desk into a proper workstation. Single-cable USB-C connection with power delivery for most laptops.', specs: [['Resolution', '3840 × 2160'], ['Connection', 'USB-C (65 W), HDMI'], ['Stand', 'Height adjustable']] },
  { name: 'iPad 10th gen with kids case', cats: ['technology', 'baby-family'], icon: 'tablet', daily: 1100, deposit: 8000, fee: 400, qty: 4, cond: 'very_good', tags: ['family'], desc: 'Tablet in a shock-proof kids case, with parental controls enabled and a selection of free offline apps.', specs: [['Storage', '64 GB'], ['Case', 'Shock-proof, handle stand']] },
  { name: 'Sony Alpha mirrorless camera kit', cats: ['photography'], icon: 'camera', daily: 3500, first: 4000, addl: 2800, weekly: 17000, deposit: 50000, fee: 500, qty: 2, cond: 'like_new', tags: ['travel'], min: 2, desc: 'Full mirrorless kit for capturing your trip: body, 28-70 mm zoom lens, two batteries, charger and a 128 GB card.', specs: [['Sensor', 'Full frame, 24 MP'], ['Lens', '28–70 mm'], ['Includes', '2 batteries, 128 GB card, strap']] },
  { name: 'Action camera with mounts', cats: ['photography', 'sports', 'outdoor'], icon: 'video', daily: 1500, deposit: 15000, fee: 300, qty: 4, cond: 'very_good', tags: ['adventure', 'waterproof'], desc: 'Waterproof action camera with chest, helmet and handlebar mounts plus a floating grip.', specs: [['Video', '5.3K / 60 fps'], ['Waterproof', '10 m without housing']] },
  { name: 'Compact travel stroller', cats: ['baby-family'], icon: 'baby', daily: 1000, weekly: 4500, deposit: 5000, fee: 0, qty: 6, cond: 'very_good', tags: ['family'], desc: 'One-hand fold stroller suitable from 6 months, with sun canopy and rain cover. Cleaned and inspected after every rental.', specs: [['Weight', '6.5 kg'], ['Age', '6 months – 4 years'], ['Includes', 'Rain cover, cup holder']] },
  { name: 'Travel cot with mattress', cats: ['baby-family'], icon: 'bed', daily: 800, deposit: 0, fee: 300, qty: 5, cond: 'good', tags: ['family'], desc: 'Foldable travel cot with a comfortable mattress and fresh fitted sheet. We set it up for you on delivery if you like.', specs: [['Age', '0 – 3 years'], ['Includes', 'Mattress, fitted sheet']] },
  { name: 'City e-bike', cats: ['sports', 'outdoor'], icon: 'bike', daily: 2800, first: 3200, addl: 2200, weekly: 13000, deposit: 25000, fee: 800, qty: 3, cond: 'very_good', tags: ['city'], desc: 'Comfortable e-bike with up to 80 km range, front basket and lock. Helmet included in two sizes.', specs: [['Range', 'Up to 80 km'], ['Includes', 'Helmet, lock, phone mount']] },
  { name: 'Yoga & home workout set', cats: ['sports'], icon: 'dumbbell', daily: 600, deposit: 0, fee: 300, qty: 6, cond: 'very_good', tags: ['wellness'], desc: 'Thick yoga mat, resistance bands, a pair of adjustable dumbbells and a foam roller — everything for a workout in your room.', specs: [['Dumbbells', '2 × 2–10 kg adjustable'], ['Mat', '6 mm, non-slip']] },
  { name: 'Universal travel adapter & power bank kit', cats: ['travel-essentials', 'technology'], icon: 'plug', daily: 400, deposit: 0, fee: 0, qty: 10, cond: 'very_good', tags: ['essentials'], desc: 'Worldwide adapter with USB-C fast charging plus a 20,000 mAh power bank and cables.', specs: [['Adapter', 'EU/UK/US/AU, 4 USB ports'], ['Power bank', '20,000 mAh, 65 W']] },
  { name: 'Beach day kit', cats: ['outdoor'], icon: 'umbrella', daily: 1200, deposit: 3000, fee: 400, qty: 5, cond: 'good', tags: ['beach', 'summer'], desc: 'Beach umbrella, two folding chairs, a cooler bag and two large towels — delivered to your door.', specs: [['Includes', 'Umbrella, 2 chairs, cooler, 2 towels']] },
  { name: 'Professional hair dryer & styler', cats: ['beauty-care'], icon: 'wind', daily: 700, deposit: 5000, fee: 300, qty: 4, cond: 'like_new', tags: ['beauty'], desc: 'Salon-grade dryer with styling attachments. Sanitised between every rental.', specs: [['Attachments', 'Diffuser, concentrator, round brush']] },
  { name: 'Espresso machine with grinder', cats: ['lifestyle'], icon: 'coffee', daily: 1300, weekly: 6000, deposit: 10000, fee: 500, qty: 3, cond: 'very_good', tags: ['apartment', 'long-stay'], min: 3, desc: 'Compact espresso machine with a burr grinder and a bag of locally roasted beans. Perfect for apartment stays.', specs: [['Includes', 'Grinder, milk jug, 250 g local beans'], ['Minimum rental', '3 days']] },
];

async function run() {
  await migrate();
  const existing = await one<any>(`SELECT count(*)::int n FROM vendor_profiles WHERE is_demo`);
  if (existing.n > 0 && !process.argv.includes('--force')) {
    console.log('Demo data already present (use --force to add again). Updating reference data only.');
  }

  await q(`INSERT INTO countries(code, name, currency, tax_rate_bps, rental_conditions) VALUES
    ('LV','Latvia','EUR',2100,'Prices include 21% VAT. Renters must be at least 18 years old.'),
    ('PT','Portugal','EUR',2300,'Prices include 23% VAT. Renters must be at least 18 years old.'),
    ('ES','Spain','EUR',2100,'Prices include 21% VAT. Renters must be at least 18 years old.')
    ON CONFLICT (code) DO NOTHING`);
  const areas = [
    ['LV', 'Riga', 'riga', 'Europe/Riga', 56.9496, 24.1052, 15],
    ['PT', 'Lisbon', 'lisbon', 'Europe/Lisbon', 38.7223, -9.1393, 18],
    ['ES', 'Barcelona', 'barcelona', 'Europe/Madrid', 41.3874, 2.1686, 15],
  ] as const;
  for (const a of areas)
    await q(`INSERT INTO service_areas(country_code, name, slug, timezone, center_lat, center_lng, radius_km) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO NOTHING`, [...a]);
  const areaId = async (slug: string) => (await one<any>('SELECT id FROM service_areas WHERE slug=$1', [slug])).id as string;

  for (const [i, [slug, name, description, icon]] of CATEGORIES.entries())
    await q(`INSERT INTO categories(slug, name, description, icon, sort_order) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (slug) DO UPDATE SET name=$2, description=$3, icon=$4, sort_order=$5`, [slug, name, description, icon, i]);

  for (const d of LEGAL_DOCUMENTS)
    await q(`INSERT INTO legal_documents(slug, title, version, body_md, is_reviewed) VALUES ($1,$2,$3,$4,false) ON CONFLICT (slug) DO UPDATE SET title=$2, version=$3, body_md=$4`, [d.slug, d.title, env.TERMS_VERSION, d.body]);

  // Fictional demo accommodations (clearly named) — not real hotels or partnerships.
  const hotels = [
    ['riga', 'Roomsir Demo Hotel Riga', 'demo-hotel-riga', 'hotel', 'Demo street 1, Riga (fictional)', 56.948, 24.11, true],
    ['riga', 'Demo Old Town Apartments', 'demo-old-town-apartments', 'apartment', 'Demo street 12, Riga (fictional)', 56.947, 24.106, false],
    ['lisbon', 'Demo Riverside Hostel Lisbon', 'demo-riverside-hostel', 'hostel', 'Demo avenue 5, Lisbon (fictional)', 38.708, -9.136, false],
    ['barcelona', 'Demo Beach Resort Barcelona', 'demo-beach-resort', 'resort', 'Demo passeig 3, Barcelona (fictional)', 41.38, 2.19, false],
  ] as const;
  for (const h of hotels)
    await q(
      `INSERT INTO hotels(service_area_id, name, slug, kind, address, lat, lng, is_partner, partner_since, description) VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $8 THEN current_date END, 'Demo accommodation for development only.') ON CONFLICT (slug) DO NOTHING`,
      [await areaId(h[0]), h[1], h[2], h[3], h[4], h[5], h[6], h[7]],
    );

  await q(`INSERT INTO discount_codes(code, kind, value, min_subtotal, description) VALUES ('DEMO10','percent',1000,2000,'Development promo code') ON CONFLICT (code) DO NOTHING`);

  const pw = await hashPassword('roomsir-demo-1');
  const mkUser = async (email: string, name: string, roles: string[]) => {
    const u = await one<any>(`INSERT INTO users(email, password_hash, full_name, email_verified_at) VALUES ($1,$2,$3,now()) ON CONFLICT (email) DO UPDATE SET full_name=EXCLUDED.full_name RETURNING id`, [email, pw, name]);
    for (const r of roles) await q(`INSERT INTO user_roles(user_id, role) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, r]);
    await q(`INSERT INTO notification_preferences(user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u.id]);
    return u.id as string;
  };
  await mkUser('customer@roomsir.test', 'Demo Customer', ['customer']);
  const vendorUser = await mkUser('vendor@roomsir.test', 'Demo Vendor Owner', ['customer', 'vendor']);
  await mkUser('admin@roomsir.test', 'Demo Admin', ['customer', 'admin']);

  if (existing.n > 0 && !process.argv.includes('--force')) {
    await pool.end();
    return;
  }

  const v = await one<any>(
    `INSERT INTO vendor_profiles(name, slug, legal_name, business_type, country_code, address, contact_name, contact_email, contact_phone, description, status, delivery_capabilities,
       delivery_conditions, collection_arrangements, is_demo, created_by, submitted_at, reviewed_at, operating_hours)
     VALUES ('Roomsir Demo Rentals','roomsir-demo-rentals','Demo vendor (development data)','company','LV','Demo street 1, Riga','Demo Vendor Owner','vendor@roomsir.test','+371 2000 0000',
       'Demo vendor used for local development. Products and stock are sample data.', 'approved', '{own_delivery,hotel_front_desk}',
       'Delivered to your room or the front desk between 09:00 and 20:00 on the start date.', 'Collected from your room or the front desk on the end date — we message you to agree a time.',
       true, $1, now(), now(), '{"mon":{"open":"09:00","close":"20:00","closed":false},"tue":{"open":"09:00","close":"20:00","closed":false},"wed":{"open":"09:00","close":"20:00","closed":false},"thu":{"open":"09:00","close":"20:00","closed":false},"fri":{"open":"09:00","close":"20:00","closed":false},"sat":{"open":"10:00","close":"18:00","closed":false},"sun":{"open":"10:00","close":"16:00","closed":true}}')
     ON CONFLICT (slug) DO UPDATE SET status='approved' RETURNING id`,
    [vendorUser],
  );
  await q(`INSERT INTO vendor_members(vendor_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, [v.id, vendorUser]);
  const allAreas = await q<any>('SELECT id, slug FROM service_areas');
  for (const a of allAreas) await q('INSERT INTO vendor_service_areas VALUES ($1,$2) ON CONFLICT DO NOTHING', [v.id, a.id]);
  const loc = await one<any>(`INSERT INTO inventory_locations(vendor_id, name, kind, service_area_id, address) VALUES ($1,'Riga demo warehouse','warehouse',$2,'Demo street 1, Riga') RETURNING id`, [v.id, await areaId('riga')]);
  const partner = await one<any>(`SELECT id FROM hotels WHERE slug='demo-hotel-riga'`);

  for (const [i, p] of PRODUCTS.entries()) {
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const prod = await one<any>(
      `INSERT INTO products(vendor_id, slug, name, description, specifications, condition, status, currency, daily_price, first_day_price, additional_day_price, weekly_price,
         deposit_amount, delivery_fee, total_quantity, min_rental_days, max_rental_days, lead_days, tags, requires_vendor_confirmation, inventory_location_id, published_at,
         rental_conditions, return_instructions, is_featured, quantity_discounts)
       VALUES ($1,$2,$3,$4,$5,$6,'active','EUR',$7,$8,$9,$10,$11,$12,$13,$14,60,1,$15,$16,$17, now() - ($18 || ' hours')::interval, $19, $20, $21, $22)
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [
        v.id, slug, p.name, p.desc, JSON.stringify(p.specs.map(([label, value]) => ({ label, value }))), p.cond, p.daily, p.first ?? null, p.addl ?? null, p.weekly ?? null,
        p.deposit ?? 0, p.fee ?? 0, p.qty, p.min ?? 1, p.tags, i % 3 !== 0, loc.id, String(i * 7),
        'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.',
        'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.',
        i < 4, JSON.stringify(p.qty >= 4 ? [{ minQuantity: 2, percentBps: 500 }] : []),
      ],
    );
    if (!prod) continue;
    for (const slugC of p.cats) await q(`INSERT INTO product_categories SELECT $1, id FROM categories WHERE slug=$2`, [prod.id, slugC]);
    for (const a of allAreas) if (i % 4 !== 3 || a.slug === 'riga') await q('INSERT INTO product_service_areas VALUES ($1,$2)', [prod.id, a.id]);
    if (i % 2 === 0) await q('INSERT INTO product_hotels VALUES ($1,$2)', [prod.id, partner.id]);
    for (let k = 0; k < 2; k++) {
      const img = await storeImage(await demoImage(p.icon, i, k), { kind: 'product_image', ownerUserId: vendorUser, vendorId: v.id });
      await q(`INSERT INTO product_images(product_id, file_id, url, srcset, alt, sort_order) VALUES ($1,$2,$3,$4,$5,$6)`, [prod.id, img.id, img.url, img.srcset, `${p.name} (demo illustration)`, k]);
    }
  }
  console.log(`Seeded demo data. Demo accounts (password "roomsir-demo-1"):
  customer@roomsir.test · vendor@roomsir.test · admin@roomsir.test`);
  await pool.end();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
