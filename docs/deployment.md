# Deployment

The app has three parts: the static frontend, the Node API (with the job worker) and PostgreSQL.

## Build

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm build
```

- `apps/marketplace/dist` is a static site. Serve it with an SPA fallback to `index.html`.
- The API runs from source with `tsx`: `pnpm --filter @roomsir/backend start`. It needs Node 22+.

## Routing

The frontend calls the API on the same origin, at `/api`, and loads files from `/uploads`. In production, put both behind one host. For example, `app.roomsir.com` serves the static files and reverse-proxies `/api/*` and `/uploads/*` to the API. The session cookie is then first-party and CORS isn't needed.

## Environment

Start from `backend/.env.example`. For production:

- `NODE_ENV=production`, `COOKIE_SECURE=true`, and `APP_URL` / `API_PUBLIC_URL` set to the public URLs.
- `PAYMENTS_MODE=stripe` with live or test Stripe keys. The API refuses to start with dev payments in production. See [payments.md](payments.md) for the webhook setup.
- `RESEND_API_KEY` so emails are actually delivered.
- `UPLOAD_DIR` on persistent storage. Back it up together with the database.

## Database

Migrations run on API start and with `pnpm db:migrate`. Don't run `db:seed` in production; it creates demo accounts. To make the first administrator:

```bash
pnpm --filter @roomsir/backend admin:grant you@example.com
```

## Workers

With `RUN_WORKER=true`, every API instance also processes jobs. Running several is safe because jobs are claimed with `SKIP LOCKED`. You can instead set `RUN_WORKER=false` on the API and run one dedicated worker with `pnpm --filter @roomsir/backend worker`.
