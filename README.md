# Roomsir

Roomsir rents out things travellers need during a stay — strollers, monitors, e-bikes, beach kits — and has them delivered to the guest's hotel or apartment, then collected afterwards. This repository holds the marketplace at **app.roomsir.com**: the customer app, vendor mode (`/vendor`) and the API, including the admin API.

## What's inside

| Path | What it is |
| --- | --- |
| `apps/marketplace` | React 18 + Vite + Tailwind PWA. Customer app and vendor mode in one build. |
| `backend` | Hono API on Node 22 with PostgreSQL, Stripe, background jobs and file uploads. |
| `packages/validation` | Shared zod schemas, the pricing engine, rental-date maths and the order status machine. Used by both the frontend and the backend. |
| `docs/` | Architecture, payments, rental policy, deployment and known limitations. |

## Running it locally

Requirements: Node 22+, pnpm 10, PostgreSQL 15+.

```bash
pnpm install
```

```bash
createdb roomsir   # or point DATABASE_URL at any empty database
```

```bash
cp backend/.env.example backend/.env
```

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

The app runs at http://localhost:5173 and proxies `/api` and `/uploads` to the API on port 8787. The API also runs migrations on start.

The seed creates demo data in Riga, Lisbon and Barcelona, and three accounts (password `roomsir-demo-1`):

- `customer@roomsir.test`: a customer
- `vendor@roomsir.test`: owner of an approved vendor with 16 products
- `admin@roomsir.test`: platform administrator (admin API)

Promo code `DEMO10` gives 10% off orders over €20.

With `PAYMENTS_MODE=dev` (the default), checkout leads to a test payment page instead of Stripe, and payouts are simulated. Nothing pretends to be a real charge: the UI says so wherever money is involved.

## Online demo

**https://kelpski.github.io/roomsir-app/**

The demo is the same app and the same API code, but the API runs inside the browser on an in-browser PostgreSQL ([PGlite](https://pglite.dev)), so it needs no server. Every visitor gets a private copy of the seeded data in their own browser. Payments are simulated and file uploads are turned off. `.github/workflows/demo-pages.yml` rebuilds it on every push to `main`. To build it locally:

```bash
pnpm --filter @roomsir/marketplace build:demo
```

The demo data is a snapshot in `apps/marketplace/demo/` (`seed.sql` plus the seeded product images). The browser replacements for the Node-only backend modules are in `apps/marketplace/src/demo/`.

## Checks

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm build
```

## Documentation

- [Architecture](docs/architecture.md)
- [Payments and the Stripe charge model](docs/payments.md)
- [Rental policy as implemented](docs/rental-policy.md)
- [Deployment](docs/deployment.md)
- [Known limitations](docs/limitations.md)
