import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const api = process.env.VITE_API_PROXY ?? 'http://localhost:8787';
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const BACKEND = here('../../backend/src/');

/** Changes when the demo data or schema changes, so visitors get a fresh copy. */
const demoVersion = () =>
  createHash('sha256').update(readFileSync(here('./demo/seed.sql'))).update(readFileSync(here('../../backend/src/db/migrations/001_core.sql'))).digest('hex').slice(0, 12);

/**
 * Demo build: bundles the real backend into the page and swaps its Node-only
 * modules (Postgres driver, crypto, Stripe, image processing, uploads, cookies)
 * for browser versions in src/demo/backend.
 */
function demoBackend(): Plugin {
  const swap: Record<string, string> = {
    'env.ts': 'env.ts',
    'db.ts': 'db.ts',
    'lib/crypto.ts': 'crypto.ts',
    'lib/stripe.ts': 'stripe.ts',
    'lib/images.ts': 'images.ts',
    'routes/uploads.ts': 'uploads.ts',
  };
  const demo = (f: string) => here(`./src/demo/backend/${f}`);
  return {
    name: 'roomsir-demo-backend',
    enforce: 'pre',
    async resolveId(source, importer, opts) {
      if (!importer?.startsWith(BACKEND)) return null;
      if (source === 'hono/cookie') return demo('cookie.ts');
      if (source.startsWith('node:') || source === '@hono/node-server/serve-static') return demo('node-stub.ts');
      const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
      const rel = r?.id.startsWith(BACKEND) ? r.id.slice(BACKEND.length) : null;
      return rel && swap[rel] ? demo(swap[rel]) : null;
    },
  };
}

/** Normal builds: keep the demo runtime (and the bundled backend) out entirely. */
function demoOff(): Plugin {
  const dir = here('./src/demo/');
  return {
    name: 'roomsir-demo-off',
    enforce: 'pre',
    async resolveId(source, importer, opts) {
      if (!importer || importer.startsWith(dir) || !source.includes('demo/')) return null;
      const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
      return r?.id.startsWith(dir) ? here('./src/demo/off.ts') : null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const isDemo = mode === 'demo';
  return {
  base: isDemo ? '/roomsir-app/' : '/',
  define: { __DEMO_VERSION__: JSON.stringify(isDemo ? demoVersion() : '') },
  plugins: [
    react(),
    ...(isDemo ? [demoBackend()] : [demoOff()]),
    VitePWA({
      disable: isDemo,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Roomsir — Travel lighter. Stay better.',
        short_name: 'Roomsir',
        description: 'Rent what you need for your stay, delivered to your accommodation.',
        theme_color: '#123f3c',
        background_color: '#f2f4f3',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        runtimeCaching: [
          { urlPattern: /\/uploads\/public\/.*\.webp$/, handler: 'CacheFirst', options: { cacheName: 'product-images', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } } },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: { '/api': { target: api, changeOrigin: false }, '/uploads': { target: api } },
  },
  preview: { port: 4173, proxy: { '/api': { target: api }, '/uploads': { target: api } } },
  build: isDemo ? { outDir: 'dist-demo', sourcemap: false, chunkSizeWarningLimit: 4000, target: 'es2022' } : { sourcemap: true, chunkSizeWarningLimit: 700 },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  };
});
