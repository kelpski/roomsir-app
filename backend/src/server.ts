import { serve } from '@hono/node-server';
import { env } from './env';
import { createApp } from './app';
import { migrate } from './db/migrate';
import { startWorker } from './lib/jobs';

await migrate(false);
const app = createApp();
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`Roomsir API listening on http://localhost:${info.port} (payments: ${env.PAYMENTS_MODE})`);
});
if (env.RUN_WORKER) startWorker();
