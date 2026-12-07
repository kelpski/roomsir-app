/**
 * Demo mode: the real Roomsir API (backend/src) runs inside the page on an
 * in-browser PostgreSQL. window.fetch is patched so `/api/*` requests go to it.
 * Each visitor gets their own private copy of the data, stored in IndexedDB.
 */
const BASE = import.meta.env.BASE_URL; // e.g. /roomsir-app/
const VERSION = __DEMO_VERSION__;

type App = { fetch: (req: Request) => Response | Promise<Response> };

let booting: Promise<App> | null = null;
let chain: Promise<unknown> = Promise.resolve();

/** Runs API work one request at a time (the in-browser database has one connection). */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => {});
  return p;
}

function boot(): Promise<App> {
  booting ??= (async () => {
    (globalThis as any).process ??= { env: { APP_URL: location.origin + BASE.replace(/\/$/, '') }, cwd: () => '/', argv: [] };
    const [db, { createApp }, jobs] = await Promise.all([import('./backend/db'), import('../../../../backend/src/app'), import('../../../../backend/src/lib/jobs')]);
    await db.initDemoDb(
      VERSION,
      () => import('../../../../backend/src/db/migrations/001_core.sql?raw').then((m) => m.default),
      () => import('../../demo/seed.sql?raw').then((m) => m.default),
    );
    const app = createApp() as App;
    const work = () => serial(async () => {
      await jobs.scheduleTicks();
      while ((await jobs.runDueJobs(20)) > 0) {
        /* drain */
      }
    }).catch((e) => console.warn('[demo jobs]', e));
    setInterval(work, 15_000);
    void work();
    (window as any).__roomsirDemoJobs = work;
    return app;
  })();
  return booting;
}

/** Product image URLs in the data are site-absolute (/uploads/...); add the Pages base path. */
const fixUploads = (s: string) => s.replace(/(?<!roomsir-app)\/uploads\/public\//g, `${BASE}uploads/public/`);

export async function installDemo() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const req = input instanceof Request ? new Request(input, init) : new Request(url.href, init);
    const app = await boot();
    const res = await serial(async () => app.fetch(req));
    if (req.method !== 'GET') void (window as any).__roomsirDemoJobs?.();
    if (!(res.headers.get('content-type') ?? '').includes('json')) return res;
    const text = fixUploads(await res.text());
    return new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
  await boot();
}

export async function resetDemo() {
  const { resetDemoDb } = await import('./backend/db');
  await serial(() => resetDemoDb());
  for (const k of Object.keys(localStorage)) if (k.startsWith('rs.')) localStorage.removeItem(k);
  sessionStorage.clear();
  location.assign(BASE);
}
