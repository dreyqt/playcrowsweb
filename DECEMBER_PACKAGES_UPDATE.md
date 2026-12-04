# December packages and Garuda reward

## Shop changes

- December replaces September, October and November in the active shop. The five tiers are $50, $100, $200, $500 and $1,000, with all 184 supplied reward entries.
- The $200 Shining Accessory Enhancement Scroll Chest is **300**, exactly as supplied. The $50 Spell Starlight Crystal I is **2,300**. Named package rewards are included once per pack and scale with quantity.
- The supplied Garuda image and event terms appear in the catalog and checkout in all six supported languages.
- Existing historical package records remain available for payment recovery and administration. Retired monthly packs cannot start a new checkout or complete an unpaid PayPal order. Already completed payments remain recoverable.
- Existing version 19 PC/Android links, Discord invite, general cumulative rewards, Boosting limits, and research features are preserved.

## December reward

Garuda of Eternity Wings is an additional reward, **once per player**, after verified December purchases reach **$1,500**. All five tiers combine at their full listed USD price multiplied by quantity. Discounts do not reduce December progress; other categories do not contribute.

The database calculates eligibility from trusted package IDs and verified payments. The administration panel shows the reservation on its qualifying order. Save the payment review immediately before granting the reward to refresh its eligibility, then check the delivery items and attach the usual backend delivery evidence. The shop does not automatically deliver an in-game item: staff must grant the reward and record delivery.

The lower $1,500 threshold also applies to existing verified December purchases. If the qualifying package was already delivered before Garuda became eligible, its original package evidence remains unchanged. The admin panel shows Garuda as pending and provides **Mark Garuda as Delivered** to record the additional reward after staff grant it. An existing delivered Garuda remains consumed; lowering the threshold does not award another.

Rejected or unverified purchases stop contributing, and an undelivered reservation can be revoked or transferred. Each order displays the snapshot from its latest review; save that review to refresh it after another order changes. Delivery validates the current reservation again. Delivered rewards remain consumed even if an order is later rejected or deleted, so subsequent purchases cannot earn another Garuda. Duplicate provider references cannot be credited again.

This event is separate from existing general cumulative rewards and the mount pre-order campaign. December packs are also recognized by the existing mount pre-order catalog; that campaign keeps its own launch and credit rules. No new calendar start/end date has been imposed on December packs.

## Deployment

The December backend update was published to `playcrows-donations` (`hicrkrhhfhvjgpwpifde`) on **25 November 2026 (Asia/Singapore)**. The live webshop already contained the December frontend, but its submission service still used the November catalog. This caused `Invalid gift package.` for every December tier.

The live deployment includes both December database migrations and these function versions: `submit-donation` 67, `paypal-checkout` 45, `recover-paypal-payment` 19, and `update-donation-discord-status` 34. Their deployed source matches this repository. Existing JWT settings and environment variables were preserved. This repair did not redeploy the frontend.

The migration service assigned live versions `20261124165924` (`december_packages_and_garuda_bonus`) and `20261124165935` (`lower_december_garuda_threshold`). These correspond to the two local SQL files below; **do not apply those SQL files again to this project**. Check migration names and reconcile these recorded versions before a future CLI database push. No unrelated historical migrations were applied.

For a fresh environment, use this deployment order:

1. Apply `supabase/migrations/20261121172350_december_packages_and_garuda_bonus.sql` if it has not already been applied, then apply `supabase/migrations/20261121175319_lower_december_garuda_threshold.sql`. The original migration remains unchanged for existing installations; the new migration sets $1,500 and updates existing qualifying accounts.
2. Deploy the four updated functions from `supabase/edgefunction/`: `paypal-checkout`, `submit-donation`, `recover-paypal-payment`, and `update-donation-discord-status`.
3. Build and deploy the frontend through its existing hosting workflow, then reopen checkout.

The database update is required before the new admin interface is used. Deploying the frontend alone does not install reward tracking or retire old checkout requests. `supabase/config.toml` now explicitly points the four donation functions to their sources under `supabase/edgefunction/`, so future CLI function deployments use the correct files. Keep existing environment variables and historical provider credentials; no new secrets are required.

Live validation recognized all five December tiers in both receipt submission and PayPal checkout. Tests deliberately used quantity zero to stop before an order could be created or PayPal contacted. A separate $1,000 submission with EVENT001 x5 and EVENT002 x5 passed package, price, and bonus validation and stopped at the missing-receipt check. No payment, receipt upload, donation record, reward delivery, or Discord message was created by these checks. The database confirms the $1,500 threshold, all five trusted package prices, supplemental Garuda delivery support, and zero probe orders. The 52 targeted handler checks and 18 isolated database checks also passed before deployment. Previous live function sources are backed up in the task workspace.

## Validation

All 142 unit/handler checks and 90 isolated PostgreSQL checks pass. They cover every reward quantity, active and archived catalogs, translated event terms, payment handling, administration, and database behavior. All four storefront browser scenarios pass with mocked requests: desktop catalog, mobile catalog, checkout/submission, and all six languages. These include all five reward lists and checkout quantities. A separate admin browser check verifies the newly earned Garuda delivery action, delivered timestamp, preserved original package evidence, and exclusion of ineligible/already rewarded orders. No live payment, reward, database mutation or Discord notification was sent during testing.

The production build and TypeScript checks pass. The obsolete unused October notice component has been removed, resolving its previous translation-key errors. Source backups and browser screenshots are retained in the task workspace; dependencies and local preview builds are not copied into the project.
