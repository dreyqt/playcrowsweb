# PHP exchange-rate update

The webshop uses the owner's fixed rate **US$1 = ₱65**. GBP retains its existing rate of **US$1 = £0.79**. Conversions share USD as their base; £1 corresponds to approximately ₱82.28 at these shop rates.

- A US$100 package costs ₱6,500 or £79 before discounts.
- A 50% discount, when eligible, gives ₱3,250 or £39.50.
- Displayed amounts, review and backend calculations use the same rate.
- Package rewards, cumulative face value and December Garuda credit are independent of cash conversion.
- Existing donation snapshots are not rewritten. Legacy PHP records without package metadata retain the old fallback rate based on their original creation time.
- PHP forms include the displayed rate. Old or missing PHP quotes are rejected before receipt uploads or order creation with a refresh/review message. Already-paid players are directed to support before paying again.
- PayPal remains USD.

Live backend: submit-donation version 71.
Applied migration: 20261207091409_php_usd_rate_65.sql.
The migration's historical fallback cutoff remains December 6, 2026 at 05:52:03 UTC, as recorded when this update was prepared.

Verification: 47 checkout/regression tests, 4 isolated PostgreSQL tests, 6 mocked currency browser scenarios, TypeScript and production build passed. Five receipt-free live API probes and a temporary-table database test verified the new rate and historical handling. No test purchases or payment charges were created.

Website source changes are saved locally. Publish the webshop to display ₱65 and send the current PHP quote. Older pages will be rejected until players load the published update.

