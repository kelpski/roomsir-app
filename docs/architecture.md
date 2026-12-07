# Architecture

## Overview

```
browser (PWA)  ──/api, /uploads──▶  Hono API (Node 22)  ──▶  PostgreSQL
apps/marketplace                     backend/                  jobs table = queue
        │                               │
        └──── packages/validation ──────┘   shared zod schemas, pricing, status machine
                                        │
                                        ├──▶ Stripe (Checkout, Connect, webhooks)
                                        ├──▶ Resend (email) or email_outbox table
                                        └──▶ Discord webhooks (ops alerts, optional)
```

One React build serves both the customer app and vendor mode. Vendor mode lives under `/vendor` and shares authentication: a user can be a customer and a member of one or more vendor teams. The admin dashboard is a separate product; this repository provides its API (`/api/admin/*`).

## Backend

- **HTTP**: Hono (`backend/src/app.ts`). Every mutating request needs the `x-requested-with: roomsir` header (CSRF guard, alongside SameSite cookies). Errors have the shape `{ error: { code, message, details: { fields } } }`.
- **Auth**: email + password (scrypt), opaque session tokens in an HttpOnly cookie, stored hashed in `sessions`. Email verification and password reset use single-use hashed tokens. Google sign-in turns on when its keys are set.
- **Vendor scoping**: vendor routes read the active vendor from the `x-vendor-id` header and check team membership and role (`owner`, `manager`, `staff`) on every request.
- **Database**: plain SQL with `pg`. The schema is in `backend/src/db/migrations`, applied by `pnpm db:migrate` and automatically at API start.
- **Jobs**: a Postgres-backed queue (`jobs` table, `FOR UPDATE SKIP LOCKED`). Periodic ticks expire unpaid holds, auto-cancel orders vendors never confirmed, release payouts, return deposits, auto-complete returned rentals and send reminders. The worker runs inside the API process when `RUN_WORKER=true`, or separately with `pnpm --filter @roomsir/backend worker`.
- **Files**: uploads are validated by content, product images are re-encoded to WebP in three sizes, and files are stored under `UPLOAD_DIR`. Private documents (vendor applications) are only served to authorised users.
- **Audit**: sensitive actions (status changes, refunds, moderation, settings) are written to `audit_log`.

## Availability and reservations

Stock is tracked per product per day. A booking takes `quantity` units for every day from start to end, inclusive. Blocks (maintenance, damage, loss) take units the same way. Reservations are created with a row lock on the product, so two customers can't book the last unit at once:

1. Checkout creates `hold` reservations that expire after `CHECKOUT_HOLD_MINUTES`.
2. A successful payment turns holds into `confirmed` reservations.
3. Cancellation or expiry releases them.

## Pricing

`packages/validation/src/pricing.ts` is the single pricing engine used by product cards, the cart, checkout and the server. It picks the cheapest valid plan (daily, first day + additional days, weekly, monthly), applies quantity discounts, and adds the delivery fee per vendor and the refundable deposit. Money is always integer minor units (cents). The server recomputes every total; the client's `expectedTotal` is only used to detect a stale cart.

## Frontend

- React 18, React Router 6, TanStack Query 5, Tailwind 3 with CSS-variable tokens for light and dark themes, and Radix primitives.
- The **stay pass** (`rs.trip` in localStorage) holds the city, the accommodation and the dates. Every price shown follows it.
- Guest favourites live in localStorage and are merged into the account on sign-in.
- Analytics events are sent only after the visitor has consented.
- It installs as a PWA. API responses are never cached by the service worker.
