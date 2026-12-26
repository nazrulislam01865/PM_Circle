# PMwaypoint — centralized plan and usage implementation

This is a complete project release based on the previous Module AI Allowances archive. It reuses the existing plan/price catalog, membership grants, prepaid subscriptions, audit events, module access matrix and AI ledger. Nothing was deployed. No real provider requests or payments were made.

## Admin workflow

1. Membership & billing → Plans & pricing: create or clone a draft with a unique stable plan code and display name; configure term durations and prices (a zero-price non-Free duration is admin-assignment-only); review and publish through the separate publication permission. Retire closes new acquisition without shortening existing terms. Restore publishes another audited catalog revision, never rewrites receipts or prior prices.
2. Membership & billing → Module access: select the new plan column and publish its service settings. Missing custom settings deny access; Free, Plus and Pro retain legacy defaults and policy precedence. Global module, release and staff/owner permissions are independent.
3. AI & editorial → AI Management → Request allowances: choose the plan, all or one module/advanced operation, reset period and caps; optionally override a matching scope per member. Configure wallet credits and concurrency separately. A quota neither enables a module nor grants credit. Staff editorial generation remains separate.
4. Membership & billing → Member memberships: assign, extend/renew or explicitly revoke a dated complimentary term with a reason. A future start must not overwrite existing unexpired complimentary access. Existing paid terms take precedence; expiry resolves at the exact boundary without cron. The existing single grant-row design intentionally rejects conflicting future complimentary grants.

## Member workflow

Account → Plan & usage displays actual assigned plan, source, service entitlements, dates/days remaining, next term, AI usage/response and output-token reset counters, wallet credits and account history. Compare and upgrade plans (Free), Upgrade, downgrade or renew (dated), and Downgrade to Free at term end (prepaid) are visibly accessible. A member's confirmed paid selection is scheduled after current prepaid access (or the current complimentary term). A verified order is the only way to activate paid access; renewals are manual prepaid terms, not automatic billing. No self-grants, retroactive false receipts, refunds or hidden payment activation. Grant-only terms are assigned by an administrator. If no other eligible term applies, expiry returns to Free.

## Deployment and data safety

New additive migrations:
- `2026_12_27_010000_add_plan_catalog_lifecycle.php`: catalog lifecycle metadata and immutable revision snapshots, preserving existing rows and price IDs.
- `2026_12_27_010010_generalize_dated_membership_grants.php`: PostgreSQL constraint allows any valid non-Free catalog identity with a finite term; old records retained, unknown new identities rejected. Historic orphan FK may be marked NOT VALID until reviewed; it does not grant those old orphans access.

Take a database and deployment-file backup; rehearse migrations on staging, preserve `.env`, existing `APP_KEY`, database and user uploads. Run `php artisan migrate --force` only against the intended backed-up server. The prior release's guest support migration remains in this ZIP. Build client and SSR from the same release and restart workers/services using the existing VPS procedure. Do not roll back to the old three-tier application/migrations after custom terms exist; retire acquisitions, review the backup and use compatible roll-forward. The package does not enable commercial stage, configure a gateway or initiate a payment. Real merchant integration and verification are required before paid activation.

## QA evidence

- Native PostgreSQL 17 on final corrected synthetic data: 38/38 tests, 661 assertions. Two previous-release migration rehearsals preserved existing Plus/legacy data and validated new term constraints. Indexed resolution examined with 6,000 added synthetic members: five reads in same request = one SQL query. No production performance claim.
- Focused SQLite: core lifecycle 23/23, 454 assertions; payment transitions 21/21, 188 assertions; catalog 4/4, 86 assertions; member experience 26/26, 613 assertions; cross-system two real HTTP journeys 2/2, 129 assertions (also included in PG). Separate entitlement tests cover plan, member, module and editorial boundaries; the final optimized allowance query preserves the existing two-query funded-member check and 16/16 focused grant tests (133 assertions). See evidence below. Counts overlap across suites and must not be added as distinct tests.
- PHP full final comparison: 1124/1176 passed, 24,727 assertions, vs previous 1098/1151. 42 inherited failures, 4 inherited errors, 6 skips; no new failing/error identities and one previous failure resolved. All newly added tests passed.
- JavaScript full comparison: 1123/1556 passed vs baseline 1121/1555. 433 inherited failures, no new failing identities, no missing test names; one inherited comparison failure resolved. Meaningful test assertions were adapted to dynamic schema and same accounting invariants; application-specific new confirmations covered.
- TypeScript, client / guest stylesheet / SSR build completed. Client manifest SHA-256 `5c8478f1d7ab2e7ca1348258c834cd4c4fe0cf359593a3af7912248bf0697699`; SSR manifest `e7a6a03ab03ef7f650bd65907f70913b47558adb06325b036c7c038519bb5c81`.
- Compiled member-browser QA: 46/46 observations and 6 DB integrity checks, including 24 final contrast/keyboard/interaction checks across phone and desktop in light and dark mode; separate design verification also passed 24/24. 390 and 1440 viewport, no overflow or JavaScript exception. Confirmed paid-term-end downgrade preserves both prepaid terms, unauthorized requests rejected and no payment orders/events created.

- Compiled admin browser QA: 11/11 outcomes, desktop and mobile; cloned custom plan, zero-price admin assignment term, published matrix, daily exam quota, publish, assignment, audit and permissions. No overflow.

The initial final QA identified a purple-on-purple downgrade button and one unnecessary catalog read in complimentary-credit issuance. Both were corrected: outlined downgrade action text has at least 6.08:1 contrast in tested states; the original unchanged funded-member performance test again passes with exactly two queries.

- Exact extracted corrected ZIP startup: 11 public route HTTP 200 responses including pricing/compare, guest admin redirects (302), three compiled assets 200, new migrations recorded. Full archive integrity and asset reference checks passed; no recognized credential patterns found.

See `docs/qa/plan-lifecycle-dec26/` for test-specific evidence, admin/member instructions, migration rehearsal and regression comparison. No live sign-off is implied by isolated tests.
