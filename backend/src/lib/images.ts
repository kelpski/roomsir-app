import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { env } from '../env';
import { one, type Db, pool } from '../db';
import { randomToken } from './crypto';

export const IMAGE_WIDTHS = [400, 800, 1600];

/** Re-encodes an image to WebP variants and records it in `files`. */
export async function storeImage(buf: Buffer, opts: { kind: string; ownerUserId: string | null; vendorId: string | null; widths?: number[]; db?: Db }) {
  const img = sharp(buf, { failOn: 'error' }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error('Unreadable image');
  const dir = new Date().toISOString().slice(0, 7);
  await mkdir(join(env.UPLOAD_DIR, 'public', dir), { recursive: true });
  const id = randomToken(12);
  const variants: Record<string, string> = {};
  for (const w of opts.widths ?? IMAGE_WIDTHS) {
    const out = await img.clone().resize({ width: Math.min(w, meta.width), withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    const p = `public/${dir}/${id}-${w}.webp`;
    await writeFile(join(env.UPLOAD_DIR, p), out);
    variants[String(w)] = p;
  }
  const main = variants['800'] ?? Object.values(variants)[0];
  const row = await one<any>(
    `INSERT INTO files(owner_user_id, vendor_id, kind, path, mime, size_bytes, width, height, variants) VALUES ($1,$2,$3,$4,'image/webp',$5,$6,$7,$8) RETURNING id`,
    [opts.ownerUserId, opts.vendorId, opts.kind, main, buf.length, meta.width, meta.height, JSON.stringify(variants)],
    opts.db ?? pool,
  );
  return {
    id: row.id as string,
    path: main,
    url: `/uploads/${main}`,
    srcset: Object.entries(variants).map(([w, p]) => `/uploads/${p} ${w}w`).join(', '),
    variants,
  };
}
