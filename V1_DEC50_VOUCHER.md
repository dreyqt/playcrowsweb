# V1 December noon-to-noon event

- Code: `V1DEC50`, 50% off V1 packages with GCash, Wise or ByBit.
- PayPal pays regular price and receives the same 4× cumulative credit.
- Starts: **December 6, 2026 at 12:00 noon GMT+8**.
- Ends: **December 7, 2026 at 12:00 noon GMT+8**, exclusive.
- UTC window: `2026-12-06T04:00:00.000Z` <= time < `2026-12-07T04:00:00.000Z`.
- 4× credit applies automatically to all V1 payment methods, with or without a code.
- Credit = full listed package USD price × quantity × 4. A $100 package earns $400 credit; eligible voucher payment is $50.
- Items, selected bonus bundles and December Garuda progress retain their usual values. A $100 December package still contributes $100 toward the $1,500 Garuda threshold.
- Existing package purchase limits apply; no new voucher redemption limit.

## Timing

Manual payments use receipt-submission time. PayPal/Paddle use the provider's verified capture time, including later submission/recovery. Approval, rejection, verification and fulfillment edits preserve the recorded credit.

The database independently calculates credit and ignores caller-supplied values. Both offers end automatically. An expired voucher must be removed and regular payment reviewed before proceeding. Receipt uploads crossing the cutoff are rejected and cleaned up.

Historical WEEKEND10 PayPal verification and V2 Boosting rules are unchanged. No historical donation rows were rewritten. The live audit found no event-period orders needing catch-up when the rule was activated.

## Website

The shop and cumulative-reward pages display a translated event notice with Upcoming and Live states. Package cards and checkout/review show active 4× estimates. All six languages explain that PayPal exclusion applies only to the 50% voucher. Staff can see recorded cumulative credit for all package categories in the admin list and existing donation notifications.

Website changes are saved locally for the owner to publish through GitHub. This task does not commit, push or deploy the frontend.

## Live backend

Database migration: `20261206040233_v1_december_noon_x4_cumulative.sql`.

- `submit-donation`: version 70.
- `recover-paypal-payment`: version 20.
- `update-donation-discord-status`: version 35.

Authentication settings preserved. PayPal checkout and webhook need no changes.

## Verification

- TypeScript and production build passed.
- 54 automated checkout/regression tests and 9 isolated PostgreSQL tests passed.
- 15 browser scenarios passed: all six languages/mobile, pre-start notice, noon boundaries, credit without a code, PayPal discount exclusion, checkout expiry and ordinary checkout after expiry.
- Live database checks used a temporary table and rollback; verified boundaries, late PayPal recovery, frozen credit on review and unchanged reward quantities.
- Five receipt-free live endpoint checks passed. No live test donations, charges, uploads or messages were created.

