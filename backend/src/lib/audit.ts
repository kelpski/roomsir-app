import type { Context } from 'hono';
import { q, type Db, pool } from '../db';
import { clientIp } from './http';

export async function audit(
  action: string,
  entity: string,
  entityId: string | null,
  data: unknown,
  opts: { c?: Context; actorId?: string | null; role?: string; db?: Db } = {},
) {
  await q(
    'INSERT INTO audit_logs(actor_user_id, actor_role, action, entity, entity_id, data, ip) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [opts.actorId ?? opts.c?.get('user')?.id ?? null, opts.role ?? null, action, entity, entityId, data ? JSON.stringify(data) : null, opts.c ? clientIp(opts.c) : null],
    opts.db ?? pool,
  );
}
