// Usage: pnpm --filter @roomsir/backend admin:grant someone@example.com
import { one, q, pool } from '../db';
const email = process.argv[2];
if (!email) throw new Error('Usage: admin:grant <email>');
const u = await one<any>('SELECT id FROM users WHERE email=$1', [email]);
if (!u) throw new Error('No such user');
await q(`INSERT INTO user_roles(user_id, role) VALUES ($1,'admin') ON CONFLICT DO NOTHING`, [u.id]);
console.log(`Granted admin to ${email}`);
await pool.end();
