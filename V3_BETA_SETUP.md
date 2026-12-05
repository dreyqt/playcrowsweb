# PlayCrows V3 Gunner beta

The V3 beta page is available at `/v3-beta`, with `/v3-beta-claim` as an alias. Links appear in the webshop and Event Center headers. The page advertises a **7-day test** with **no automatic closing date**. `2026-12-03` identifies the supplied client release, not a test start/end timestamp.

## Client and registration links

- PC: https://download.playcrows.com/p/261203-PlayCrows_v3.zip
- Android: https://download.playcrows.com/p/261203-PlayCrows_v3.apk
- Registration: https://accountdev.playcrows.com/register.php

All three URLs returned HTTP 200 during verification. The public page and its copyable announcements use these exact links in English, Korean, Thai, Portuguese, Traditional Chinese, and Russian. They announce the new Gunner class without carrying over V2 server rates or beta-diamond promises.

## Promotion claims

The previous beta promotion mechanics are retained for the new V3 campaign:

- Share the new V3 announcement in five public Facebook groups (English, Thai, Portuguese), or on five promotional/community sites (Korean, Traditional Chinese, Russian), and supply five distinct direct post links.
- Invite five users through a personal Discord invite and attach an Invite Tracker screenshot.
- Livestream V3 gameplay for at least four hours and supply a public stream/replay link.

These conditions require staff review. No automatic in-game fulfillment or new reward quantities were added. After a claim is approved, the same player/Discord account can request the same event again once **24 hours have elapsed from that approved claim's submission time**. Each event has its own cooldown. Rejected claims can be corrected and resubmitted immediately, including after new claims close. A current **For Review** or **Pending** claim stays in the review queue; players wait for its result before retrying.

The original beta implementation used a calendar-day reset at midnight GMT+8. The corrected rule uses the requested full 24-hour interval, measured with the claim's immutable `created_at` timestamp. Approval and later review/duplicate-metadata updates do not restart this clock. A fresh claim after an expired cooldown still requires new claims to be open.

## Administration

Open `/admin/v3-beta-claims` with an existing authorized administrator account. Review new claims as **For Review**, move valid claims to **Pending**, then mark them **Processed** after fulfillment. Rejection requires a reason. The dashboard includes a manual **Open new V3 claims / Close new V3 claims** control. Closing new claims still permits eligible rejected retries and does not remove downloads or historical results.

V3 uses separate `v3_beta_claims`, `v3_beta_claim_settings`, and the private `v3-beta-proofs` bucket. The public status, eligibility, submission, and results functions are `get_v3_beta_claim_status`, `get_v3_beta_claim_eligibility`, `submit_v3_beta_claim`, and `get_v3_beta_public_results`. Public results expose only the existing Discord/event/status/review-note fields. Player IDs, nicknames, proof links, screenshots, and reference codes are not included in public results. Eligibility returns a rejected reference only after matching both the submitted Player ID and Discord ID for that event.

Historical V2 claims, proofs, settings, and administration remain unchanged. Do not run `V2_BETA_CLAIM_RESET.sql` to open V3. V3 is a beta participation page; it is not added as a payment server.

## Correcting a rejected claim

Rejected results now include **Correct and resubmit**. This returns the player to the selected event's form, clears the old success screen, and requires confirmation again. Existing inputs are retained only when the event and Discord identity match the form currently held in that browser. Other players' private fields and proofs are never fetched from public results. Returning from Results through **Submit Claim** also clears a stale success screen.

The page refreshes status when returning to the form and checks eligibility before uploading a screenshot or submitting. While new claims are closed, the player must enter the **same Player ID and Discord ID** as their eligible rejected claim (case and outer whitespace are ignored), and select the same event. They may correct their nickname and proof. New or unmatched claims remain closed. An approved claim blocks the same event for either matching identity only until its 24-hour cooldown expires. An older rejection that was followed by approval cannot be used to bypass closure for a fresh claim. An application already under review is kept in the queue instead of creating concurrent applications.

Rejected Discord claims can upload a replacement screenshot to `retry/<rejected-reference>/<UTC-date>/<uuid>.<extension>`. These uploads remain private and append-only. The server checks the rejected reference, both identities, event, and current eligibility again before accepting the claim. Previously uploaded proof can be reused for the same draft after a failed request or rejection; switching player/Discord invalidates the browser's cached upload.

Every retry creates a new **For Review** record, preserving the original rejection and note. V2 data and existing V3 claims are not reset. The follow-up migration leaves the live open/closed setting unchanged.

## Deployment order

The original migration `supabase/migrations/20261204022152_v3_beta_claim_event.sql` was applied to the live `playcrows-donations` project on **4 December 2026 (Asia/Singapore)**. Do not apply that migration again. The December 5 read-only investigation found new V3 claims closed; this repair does not reopen them.

The retry fix and cooldown correction are **local and unpublished**. Apply these migrations in order using the existing Supabase migration workflow, then publish the frontend through the existing Vercel workflow:

1. `supabase/migrations/20261204164838_v3_beta_rejected_resubmissions.sql`
2. `supabase/migrations/20261205025853_v3_beta_24_hour_cooldown.sql`

The second migration replaces the earlier permanent approval restriction with the 24-hour cooldown. Deploy both together before publishing the frontend. CLI-generated filenames use UTC. The frontend requires the eligibility RPC, and rejected screenshot uploads require the updated storage policy. No donation Edge Function changes or new secrets are needed.

For a fresh environment, apply `20261204022152_v3_beta_claim_event.sql` first, then both migrations listed above before publishing the frontend. The original creates the independent campaign; the follow-up migrations preserve its current setting and history. As of the December 5 read-only check, only the original migration was applied to the live project.

## Validation

- TypeScript and production build checks pass.
- `tests/v3-beta-db.cjs`: 42 isolated PostgreSQL checks pass against all three V3 migrations, covering repeated rejection retries, closed-campaign eligibility, the exact 24-hour boundary, repeat approvals, review guards, private uploads, identity/path checks, permissions, and preserved V2/history/settings.
- `tests/v3-beta-retry-browser.cjs`: 17 browser scenarios pass for successful submission → rejected result → corrected retry, cooldown expiry without reloading, ordinary tab reset, same-file reuse, closed/approved/under-review eligibility, private draft clearing, six languages, mobile layout, status failures, and admin wording. All remote requests are mocked or blocked; no real claims or uploads are created.

The database test requires `@electric-sql/pglite`; browser checks require `@playwright/test` and Microsoft Edge. They may be supplied through `NODE_PATH` from an isolated QA installation without changing production dependencies. Run `node --test tests/v3-beta-db.cjs`, `node tests/v3-beta-retry-browser.cjs`, `node node_modules/typescript/bin/tsc --noEmit`, and `npm run build`.

Public RPCs intentionally accept anonymous visitors. The eligibility RPC returns only eligibility, a reason code, and a matching rejected reference; the upload helper returns only a boolean. Private tables have no anonymous read/direct-write grants. Admin review updates retain row-level security and the shared transaction lock. No public proof read/delete access is granted.
