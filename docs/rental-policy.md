# Rental policy (as implemented)

These rules are what the code enforces today. The customer-facing legal texts (`/legal/*`) are drafts and need review by a lawyer before launch.

## Dates

- Rental days are inclusive. 12–15 December is 4 days. The item is delivered on the first day and collected on the last.
- Each product sets its minimum and maximum rental length and how many days' notice it needs.
- The start date is checked in the city's own time zone.

## Delivery coverage

A product can only be booked for a city its vendor serves. When the vendor has chosen specific hotels, only for those hotels. The stay pass checks coverage before anything is added to the cart, and checkout checks it again.

## Vendor confirmation

- Orders are confirmed straight away when the vendor has turned on automatic acceptance and no product in the order needs manual confirmation.
- Otherwise the order waits for the vendor. If the vendor hasn't accepted it by the start date, it is cancelled and fully refunded automatically.

## Cancellation

- **Customer**: free cancellation, with a full refund of rental, delivery and deposit, until 48 hours before the start date. After that, the customer contacts support.
- **Vendor**: can reject or cancel an order with a reason. The customer gets a full refund.
- **Admin**: can cancel at any stage, with a full or partial refund.

## Deposits

The deposit is charged with the order. It is refunded once the items are marked returned, unless the vendor reports damage or missing items. A report opens a dispute and holds the deposit until an administrator resolves it. A returned rental is completed automatically after 48 hours.

## Extensions

A customer can ask to extend an active or upcoming rental. The vendor approves or declines. After approval, the customer pays the difference. The new end date and the extra stock are only reserved once that payment succeeds.

## Reviews

A customer can review each item once the rental has been returned. Reviews are published straight away unless review moderation is on. Ratings are only shown when real reviews exist; nothing is seeded or estimated.
