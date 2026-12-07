import { q, type Db, pool } from '../db';

export type JobKind =
  | 'email'
  | 'discord'
  | 'tick.release_reservations'
  | 'tick.expire_orders'
  | 'tick.lifecycle'
  | 'tick.reminders'
  | 'tick.payouts';

/** Enqueue a job. With a dedupe key, enqueueing the same logical job twice is a no-op. */
export async function enqueue(kind: JobKind, payload: Record<string, unknown>, opts: { dedupeKey?: string; runAt?: Date; db?: Db } = {}) {
  await q(
    `INSERT INTO jobs(kind, payload, dedupe_key, run_at) VALUES ($1,$2,$3,$4) ON CONFLICT (dedupe_key) DO NOTHING`,
    [kind, JSON.stringify(payload), opts.dedupeKey ?? null, opts.runAt ?? new Date()],
    opts.db ?? pool,
  );
}

type Handler = (payload: any) => Promise<void>;
const handlers = new Map<string, Handler>();
export function registerJob(kind: JobKind, fn: Handler) {
  handlers.set(kind, fn);
}

export async function runDueJobs(limit = 20): Promise<number> {
  // Recover jobs whose worker died mid-run.
  await q(`UPDATE jobs SET status='pending', locked_at=NULL WHERE status='running' AND locked_at < now() - interval '10 minutes'`);
  const jobs = await q<any>(
    `UPDATE jobs SET status='running', locked_at=now(), attempts=attempts+1
      WHERE id IN (SELECT id FROM jobs WHERE status='pending' AND run_at <= now() ORDER BY run_at LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING *`,
    [limit],
  );
  for (const job of jobs) {
    const fn = handlers.get(job.kind);
    try {
      if (!fn) throw new Error(`No handler for ${job.kind}`);
      await fn(job.payload);
      await q(`UPDATE jobs SET status='done', locked_at=NULL, last_error=NULL WHERE id=$1`, [job.id]);
    } catch (e: any) {
      const failed = job.attempts >= job.max_attempts;
      const backoffSec = Math.min(3600, 30 * 2 ** job.attempts);
      await q(`UPDATE jobs SET status=$2, locked_at=NULL, last_error=$3, run_at = now() + ($4 || ' seconds')::interval WHERE id=$1`, [
        job.id,
        failed ? 'failed' : 'pending',
        String(e?.stack ?? e).slice(0, 2000),
        String(backoffSec),
      ]);
      console.error(`[job ${job.kind}#${job.id}] ${failed ? 'failed permanently' : 'will retry'}:`, e?.message ?? e);
    }
  }
  return jobs.length;
}

/** Schedules periodic ticks; dedupe keys per time-bucket stop multiple instances from double-running them. */
export async function scheduleTicks(now = new Date()) {
  const minute = Math.floor(now.getTime() / 60_000);
  const quarter = Math.floor(minute / 15);
  await enqueue('tick.release_reservations', {}, { dedupeKey: `tick.release:${minute}` });
  await enqueue('tick.expire_orders', {}, { dedupeKey: `tick.expire:${minute}` });
  await enqueue('tick.lifecycle', {}, { dedupeKey: `tick.lifecycle:${quarter}` });
  await enqueue('tick.reminders', {}, { dedupeKey: `tick.reminders:${quarter}` });
  await enqueue('tick.payouts', {}, { dedupeKey: `tick.payouts:${quarter}` });
}

export function startWorker(intervalMs = 5000) {
  let busy = false;
  let lastTick = 0;
  const loop = async () => {
    if (busy) return;
    busy = true;
    try {
      if (Date.now() - lastTick > 60_000) {
        lastTick = Date.now();
        await scheduleTicks();
      }
      while ((await runDueJobs()) > 0) {
        /* drain */
      }
    } catch (e) {
      console.error('[worker]', e);
    } finally {
      busy = false;
    }
  };
  const t = setInterval(loop, intervalMs);
  void loop();
  return () => clearInterval(t);
}
