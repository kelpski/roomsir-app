# Known limitations

These are deliberate gaps, not hidden ones. Wherever an integration isn't configured, the UI hides it or says so; nothing is simulated silently.

- **Admin dashboard UI** isn't part of this repository. The admin API covers vendor approvals, change requests, moderation, refunds, disputes, catalogue data, discount codes and analytics.
- **Address-level coverage**: without `GOOGLE_PLACES_API_KEY`, place search covers seeded hotels and cities only, and delivery coverage is checked per city rather than per exact address.
- **Apple sign-in and push notifications** aren't implemented. Google sign-in appears only when its keys are set.
- **Rate limiting** is kept in memory per API instance. With several instances, move it to Postgres or Redis.
- **Email** without a Resend key is written to the `email_outbox` table instead of being sent.
- **Uploads** go to local disk (`UPLOAD_DIR`). There's no object-storage adapter yet.
- **Taxes**: prices are shown VAT-inclusive, with no per-country VAT breakdown or invoicing.
- **Legal texts** under `/legal` are drafts and need legal review.
- **Currency**: everything is in EUR. The data model stores a currency per product and order, but there's no conversion.
- **Demo imagery**: seeded product photos are generated illustrations and are labelled as such in their alt text.
