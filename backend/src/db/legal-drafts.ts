/**
 * DRAFT legal templates for development. They are NOT legal advice and have
 * not been reviewed by a lawyer. Replace them with professionally reviewed
 * documents (stored in legal_documents) before launch.
 */
const NOTICE = '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.\n\n';

export const LEGAL_DOCUMENTS = [
  {
    slug: 'terms',
    title: 'Terms and conditions',
    body: `${NOTICE}## 1. About Roomsir\nRoomsir operates an online marketplace where independent vendors offer items for short-term rental to travellers. The rental contract for each item is between you and the vendor; Roomsir provides the platform and processes payments on the vendor's behalf.\n\n## 2. Accounts\nYou may browse without an account. You are responsible for the accuracy of the information you provide and for activity on your account.\n\n## 3. Bookings and payment\nA booking is confirmed only after your payment has been verified by our payment provider. Prices shown at checkout include applicable VAT unless stated otherwise. Refundable security deposits are shown separately.\n\n## 4. Use of rented items\nUse items with reasonable care, for their intended purpose, and only at or near the delivery location unless designed for outdoor use.\n\n## 5. Liability\nNothing in these terms limits liability that cannot be limited by law, including your statutory rights as a consumer.\n\n## 6. Contact\nQuestions? Contact Roomsir support from your account.`,
  },
  {
    slug: 'privacy',
    title: 'Privacy policy',
    body: `${NOTICE}## What we collect\nAccount details (name, email, phone), delivery details for your rentals, order and payment records (we never store full card numbers — payments are processed by Stripe), and — only with your consent — anonymous usage analytics.\n\n## Why\nTo provide rentals, deliver and collect items, process payments and refunds, prevent fraud, meet legal obligations (e.g. bookkeeping) and, if you opt in, to send marketing emails.\n\n## Sharing\nVendors receive the information needed to fulfil your rental (name, phone, delivery location, room number). Payment data is processed by Stripe.\n\n## Retention\nFinancial records are kept for the period required by law. When you delete your account, personal data is erased or pseudonymised except where retention is legally required.\n\n## Your rights\nUnder the GDPR you can access, export, correct and delete your data, and object to or restrict processing. You can export your data and delete your account in Account → Privacy.`,
  },
  {
    slug: 'rental-agreement',
    title: 'Rental agreement',
    body: `${NOTICE}## Rental period\nRental dates are inclusive: the start date (delivery day) and the end date (collection day) both count as rental days.\n\n## Condition and care\nItems are delivered clean and in working order. Report any problem within 24 hours of delivery through your rental page.\n\n## Damage, loss and deposit\nWhere a refundable deposit applies, it is returned after the item is collected in the condition it was delivered (normal wear excepted). If an item is damaged or missing, the vendor may open a claim; Roomsir reviews claims before any deduction.\n\n## Extensions\nYou can request to extend a rental. Extensions depend on availability and vendor approval and are charged at the item's rental rates.`,
  },
  {
    slug: 'cancellation',
    title: 'Cancellation and refund policy',
    body: `${NOTICE}- **Free cancellation** up to 48 hours before the rental start date, for items not yet out for delivery. You receive a full refund, including the deposit.\n- **Vendor rejection or no confirmation:** if a vendor declines your booking, or does not confirm it before the start date, that part of the order is cancelled and refunded in full automatically.\n- **Later cancellations:** contact support; refunds are assessed case by case.\n- Refunds go back to the original payment method and typically appear within 5–10 business days.\n\nThe 14-day EU right of withdrawal does not apply to rental services provided for a specific date or period (Directive 2011/83/EU, Art. 16(l)).`,
  },
  {
    slug: 'delivery-returns',
    title: 'Delivery and return policy',
    body: `${NOTICE}## Delivery\nItems are delivered to your accommodation (room or front desk) or another supported address within the vendor's delivery area on the start date. Delivery fees, if any, are shown before checkout. Roomsir does not offer live GPS tracking; status updates appear on your rental page.\n\n## Collection\nItems are collected on the end date. Please have all accessories packed as described in the return instructions.\n\n## Coverage\nWe validate that your address is within a supported delivery zone before checkout.`,
  },
  {
    slug: 'vendor-terms',
    title: 'Vendor terms',
    body: `${NOTICE}## Listings\nVendors must describe items accurately, keep availability up to date and only list items they are entitled to rent out.\n\n## Orders\nVendors confirm or decline bookings promptly. Declining after payment triggers a full refund to the customer.\n\n## Fees and payouts\nRoomsir charges a commission on the rental value (shown in your vendor dashboard). Payouts are transferred via Stripe Connect after the rental is completed.\n\n## Quality and safety\nItems must be clean, safe and compliant with applicable product-safety law.`,
  },
  {
    slug: 'cookies',
    title: 'Cookie policy',
    body: `${NOTICE}Roomsir uses strictly necessary cookies to keep you signed in, remember your cart and protect forms. With your consent we also record anonymous usage events to improve the marketplace. You can change your choice at any time in the cookie preferences.`,
  },
];
