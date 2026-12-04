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

These conditions require staff review. No automatic in-game fulfillment or new reward quantities were added. Each player/Discord account can have one active claim per event per day in GMT+8. Rejected claims can be corrected and resubmitted.

## Administration

Open `/admin/v3-beta-claims` with an existing authorized administrator account. Review new claims as **For Review**, move valid claims to **Pending**, then mark them **Processed** after fulfillment. Rejection requires a reason. The dashboard includes a manual **Open claims / Close claims** control. Closing claims does not remove downloads or historical results.

V3 uses separate `v3_beta_claims`, `v3_beta_claim_settings`, and the private `v3-beta-proofs` bucket. The public status, submission, and results functions are `get_v3_beta_claim_status`, `submit_v3_beta_claim`, and `get_v3_beta_public_results`. Public results expose only the existing Discord/event/status/review-note fields. Player IDs, nicknames, proof links, screenshots, and reference codes remain private.

Historical V2 claims, proofs, settings, and administration remain unchanged. Do not run `V2_BETA_CLAIM_RESET.sql` to open V3. V3 is a beta participation page; it is not added as a payment server.

## Deployment order

The migration `supabase/migrations/20261204022152_v3_beta_claim_event.sql` was applied to the live `playcrows-donations` project on **4 December 2026 (Asia/Singapore)**. Live checks confirm V3 claims are enabled, V2 remains closed, and the V3 proof bucket and claim records are private. The migration filename matches the version recorded by the migration service. Do not apply it again to this project.

For another environment, apply this migration before deploying the frontend. It creates the separate campaign with claims enabled and keeps the existing V2 campaign unchanged. No donation Edge Function updates are required for this change.

The source files include both public and administrator routes. Deploy the frontend through the repository's existing Vercel workflow after applying the migration. Existing Supabase public environment variables remain the same; no new secrets are needed.

## Validation

- Production build and TypeScript checks pass.
- 19 existing package and event-link checks pass.
- 22 isolated PostgreSQL checks pass for submissions, daily limits, retries, duplicate proofs, review transitions, permissions, and manual closing/reopening.
- Browser checks pass on desktop/mobile and all six languages, including all three claim types, results, private screenshot requests, closed/error/loading states, admin access, and navigation. External services were mocked; no real claim, upload, or reward was created during browser testing.
- Live API checks verify the open status, public results, rejection of invalid submissions, and blocked anonymous access to private claim records.

The three public RPCs intentionally accept anonymous visitors: they expose only the campaign switch, the limited public results, and a validated submission operation. Private tables have no anonymous read/direct-write grants, and admin-only updates use row-level security. Public proof access/deletion is not granted. Routine advisories for these intentional public RPCs were reviewed.
