# Payments

## Charge model: separate charges and transfers

Roomsir is the merchant of record. The customer pays one Stripe Checkout session for the whole order, which may include several vendors. When each vendor's part of the rental is complete, Roomsir transfers that vendor's earnings to their Stripe Connect Express account.

- Checkout: `POST /api/checkout/session` creates the order, places inventory holds and opens a Stripe Checkout session with an idempotency key. The order total is computed on the server.
- Confirmation: the `checkout.session.completed` webhook (`POST /api/webhooks/stripe`, signature-checked) marks the order paid. `POST /api/checkout/verify` does the same when the customer comes back, so a delayed webhook doesn't leave them waiting. Both paths are idempotent.
- Transfers: `transfers.create` with `transfer_group = order id` and `source_transaction` set to the original charge, so a transfer never outruns the funds it comes from.
- Payout timing: a vendor's payout becomes due `PAYOUT_DELAY_DAYS` after their part of the order is completed. Payouts are held while a dispute is open or while the vendor's account cannot receive transfers.

## What a vendor earns

```
gross       = rental (after quantity discounts) + delivery fee
commission  = gross × commission rate (default 15%, set per vendor)
earnings    = gross − commission − refunds attributed to the vendor
```

Deposits are collected with the order but are never part of gross or earnings. They go back to the customer when the rental is returned and the vendor hasn't reported damage. If damage is reported, the deposit is held until an administrator resolves the dispute.

Discount codes are funded by the platform, so vendor earnings are not affected.

## Refunds

All refunds go through `processRefund` (`backend/src/services/refunds.ts`). It:

1. Records the refund with an idempotency key.
2. Caps it at what is still refundable.
3. Executes it in Stripe.
4. Updates the order, fulfillment and payment totals.

Refunds are split into a rental portion and a deposit portion, so the finance reports stay correct.

## Rental extensions

An extension is a separate payment. The customer asks, the vendor approves, and the customer then pays the difference through a new Checkout session. The new end date and the extra stock reservation take effect only once that payment succeeds.

## Development mode

With `PAYMENTS_MODE=dev`, Checkout is replaced by `/checkout/test-payment/:orderId`, which can simulate a success or a declined card. Transfers are recorded with `dev_tr_…` ids. The API refuses to start in production with dev payments.

## Setting up Stripe

1. Set `PAYMENTS_MODE=stripe`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
2. Create a webhook endpoint at `https://<api-host>/api/webhooks/stripe`. Subscribe it to `checkout.session.completed`, `checkout.session.expired`, `charge.refunded` and `account.updated`, including Connect events.
3. Enable Connect Express in the Stripe dashboard. Vendors finish onboarding from **Vendor → Finances**.
