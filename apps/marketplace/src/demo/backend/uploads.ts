/** Demo replacement for backend/src/routes/uploads.ts. */
import { Hono } from 'hono';

export const uploads = new Hono();
uploads.all('*', (c) => c.json({ error: { code: 'demo_uploads_disabled', message: 'Uploading files isn’t available in the demo. Everything else works.' } }, 403));
