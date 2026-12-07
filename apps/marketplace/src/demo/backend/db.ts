/** Demo replacement for backend/src/db.ts: PostgreSQL running in the browser (PGlite),
 * persisted in IndexedDB. API requests are serialised by the fetch shim, so a plain
 * BEGIN/COMMIT on the single connection is enough for transactions. */
import { PGlite, types } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';

let pg: PGlite;
const DATA_DIR = 'idb://roomsir-demo';

export async function initDemoDb(version: string, schema: () => Promise<string>, seed: () => Promise<string>) {
  pg = await PGlite.create(DATA_DIR, {
    extensions: { citext },
    relaxedDurability: true,
    parsers: { [types.DATE]: (v: string) => v, [types.INT8]: (v: string) => Number(v), [types.NUMERIC]: (v: string) => (v == null ? null : Number(v)) },
  });
  const meta = await pg.query<{ t: string | null }>(`SELECT to_regclass('public.demo_meta')::text AS t`);
  let fresh = !meta.rows[0]?.t;
  if (!fresh) {
    const v = await pg.query<{ version: string }>('SELECT version FROM demo_meta');
    if (v.rows[0]?.version !== version) {
      await resetSchema();
      fresh = true;
    }
  }
  if (fresh) {
    await pg.exec(await schema());
    await pg.exec(`SET session_replication_role = replica;\n${await seed()}\nSET session_replication_role = DEFAULT;`);
    await pg.exec(`CREATE TABLE demo_meta(version text); INSERT INTO demo_meta VALUES ('${version.replace(/'/g, '')}');`);
  }
}

async function resetSchema() {
  await pg.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
}

/** Wipes everything; the next page load re-creates the demo data. */
export async function resetDemoDb() {
  await resetSchema();
}

const run = (sql: string, params?: unknown[]) => pg.query(sql, (params ?? []) as any[]);

const client = { query: run, release() {} };
export const pool = { query: run, connect: async () => client };
export type Db = typeof pool | typeof client;

export async function q<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  const r = await db.query(sql, params);
  return r.rows as T[];
}
export async function one<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T | null> {
  const rows = await q<T>(sql, params, db);
  return rows[0] ?? null;
}
export async function tx<T>(fn: (c: typeof client) => Promise<T>): Promise<T> {
  await run('BEGIN');
  try {
    const out = await fn(client);
    await run('COMMIT');
    return out;
  } catch (e) {
    await run('ROLLBACK').catch(() => {});
    throw e;
  }
}
