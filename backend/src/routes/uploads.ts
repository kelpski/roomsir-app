import { Hono } from 'hono';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { env } from '../env';
import { one } from '../db';
import { badRequest, forbidden, notFound } from '../lib/http';
import { requireUser, requireVendor } from '../lib/auth';
import { rateLimit } from '../lib/ratelimit';
import { randomToken } from '../lib/crypto';
import { storeImage, IMAGE_WIDTHS } from '../lib/images';

export const uploads = new Hono();

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf'];
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Uploads are validated by content (sharp decodes images; PDFs are sniffed),
 * re-encoded to WebP in several widths for responsive delivery, and stored
 * under UPLOAD_DIR. Documents are private and served only to their owners.
 */
uploads.post('/', rateLimit('upload', 60, 10 * 60_000), async (c) => {
  const u = requireUser(c);
  const form = await c.req.formData();
  const file = form.get('file');
  const kind = String(form.get('kind') ?? '');
  if (!(file instanceof File)) throw badRequest('no_file', 'Choose a file to upload.');
  if (!['product_image', 'document', 'avatar', 'review_image', 'logo'].includes(kind)) throw badRequest('invalid_kind', 'Unknown upload type.');
  if (file.size > MAX_BYTES) throw badRequest('too_large', 'Files must be 8 MB or smaller.');
  let vendorId: string | null = null;
  if (kind === 'product_image' || kind === 'logo') vendorId = (await requireVendor(c, { approved: false })).vendorId;
  const buf = Buffer.from(await file.arrayBuffer());
  const dir = new Date().toISOString().slice(0, 7);
  await mkdir(join(env.UPLOAD_DIR, kind === 'document' ? 'private' : 'public', dir), { recursive: true });
  const id = randomToken(12);

  if (kind === 'document') {
    if (!DOC_TYPES.includes(file.type)) throw badRequest('invalid_type', 'Upload a PDF, JPG, PNG or WebP file.');
    const isPdf = buf.subarray(0, 5).toString() === '%PDF-';
    if (file.type === 'application/pdf' ? !isPdf : !(await sharp(buf).metadata().catch(() => null))) throw badRequest('invalid_file', 'This file appears to be damaged or of the wrong type.');
    const path = `private/${dir}/${id}${isPdf ? '.pdf' : '.bin'}`;
    await writeFile(join(env.UPLOAD_DIR, path), buf);
    const row = await one<any>(`INSERT INTO files(owner_user_id, vendor_id, kind, path, mime, size_bytes, is_private) VALUES ($1,$2,'document',$3,$4,$5,true) RETURNING id`, [u.id, vendorId, path, file.type, buf.length]);
    return c.json({ file: { id: row.id, mime: file.type, size: buf.length } }, 201);
  }

  if (!IMAGE_TYPES.includes(file.type)) throw badRequest('invalid_type', 'Upload a JPG, PNG, WebP or AVIF image.');
  const meta = await sharp(buf).metadata().catch(() => null);
  if (!meta?.width || !meta.height) throw badRequest('invalid_file', 'This image could not be read.');
  if (meta.width < 300 || meta.height < 300) throw badRequest('too_small', 'Images should be at least 300×300 pixels.');
  const stored = await storeImage(buf, { kind, ownerUserId: u.id, vendorId, widths: kind === 'avatar' || kind === 'logo' ? [400] : IMAGE_WIDTHS });
  return c.json({ file: { id: stored.id, url: stored.url, srcset: stored.srcset } }, 201);
});

/** Private documents: owner, members of the owning vendor, or admins. */
uploads.get('/private/:id', async (c) => {
  const u = requireUser(c);
  const f = await one<any>('SELECT * FROM files WHERE id=$1 AND is_private', [c.req.param('id')]);
  if (!f) throw notFound('File');
  const member = f.vendor_id ? await one('SELECT 1 FROM vendor_members WHERE vendor_id=$1 AND user_id=$2', [f.vendor_id, u.id]) : null;
  if (f.owner_user_id !== u.id && !member && !u.roles.includes('admin')) throw forbidden();
  const data = await readFile(join(env.UPLOAD_DIR, f.path));
  c.header('Content-Type', f.mime);
  c.header('Cache-Control', 'private, no-store');
  c.header('Content-Disposition', 'inline');
  return c.body(data);
});
