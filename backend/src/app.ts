import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { relative } from 'node:path';
import { env, integrations } from './env';
import { ApiError } from './lib/http';
import { loadUser } from './lib/auth';
import { auth } from './routes/auth';
import { catalog } from './routes/catalog';
import { shopping } from './routes/shopping';
import { rentals } from './routes/rentals';
import { account } from './routes/account';
import { vendor } from './routes/vendor';
import { uploads } from './routes/uploads';
import { webhooks } from './routes/webhooks';
import { admin } from './routes/admin';
import { misc } from './routes/misc';
import { registerWorkflows } from './services/workflows';

export function createApp() {
  registerWorkflows();
  const app = new Hono();
  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-site' }));

  // Public, content-hashed upload variants (product images, avatars, logos).
  app.use('/uploads/public/*', serveStatic({ root: relative(process.cwd(), env.UPLOAD_DIR), rewriteRequestPath: (p) => p.replace(/^\/uploads/, ''), onFound: (_p, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.use('/api/uploads/public/*', serveStatic({ root: relative(process.cwd(), env.UPLOAD_DIR), rewriteRequestPath: (p) => p.replace(/^\/api\/uploads/, ''), onFound: (_p, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));

  const api = new Hono();
  // CSRF defence: state-changing requests must come from our own origin (or be the signed Stripe webhook).
  api.use('*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && !c.req.path.startsWith('/api/webhooks/')) {
      const origin = c.req.header('origin');
      const allowed = [new URL(env.APP_URL).origin];
      if (origin && !allowed.includes(origin)) throw new ApiError(403, 'bad_origin', 'Request origin not allowed.');
      if (!origin && c.req.header('x-requested-with') !== 'roomsir') throw new ApiError(403, 'bad_origin', 'Missing request origin.');
    }
    await next();
  });
  api.route('/webhooks', webhooks);
  api.use('*', loadUser);
  api.get('/health', (c) => c.json({ ok: true, integrations }));
  api.route('/auth', auth);
  api.route('/', catalog);
  api.route('/', shopping);
  api.route('/rentals', rentals);
  api.route('/account', account);
  api.route('/vendor', vendor);
  api.route('/uploads', uploads);
  api.route('/admin', admin);
  api.route('/', misc);
  app.route('/api', api);

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));
  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, details: err.details ?? null } }, err.status as any);
    console.error(err);
    return c.json({ error: { code: 'server_error', message: 'Something went wrong on our side. Please try again.' } }, 500);
  });
  return app;
}
