# PMwaypoint Project Audit

**Build:** PMwaypoint-Fully-Merged-Project.zip, 21 December 2026  
**SHA-256:** `aa8f8ead78749206a8517693699e1c0afb56419c859deadb308d759a263436d6`  
**Release decision:** Ready for staging review. Not deployed or cleared for production.

This audit updates the historical Batch 1 audit included in the repository. It covers the final merged package, not the independent nine-module or Growth Prototype archives. It summarizes recorded QA and the packaged source; it is not a new production or penetration test.

## 1. Scope and architecture

One Laravel application serves an Inertia/React frontend with Vite-built assets. The standalone launch landing is a Blade view. The deployment architecture remains PostgreSQL and Redis; those services were not changed or exercised live in this audit.

| Area | Final implementation and boundary |
|---|---|
| Main homepage | The original Home page, its stylesheet, header/footer, and default member landing are retained. The donor homepage was not imported. |
| Non-home designs | The donor design is integrated on Challenge, Newsroom, Community, authentication, Growth, profile/account, search, membership, help/legal, and the relevant editorial review screen. Protected actions keep server-side permissions and persistence. |
| Public header and footer | Regular guest pages reuse the actual homepage components, with active route state, feature visibility and CMS footer settings. Growth styles are scoped so adopting the shared components does not restyle its page bodies. Dedicated authentication, member/admin, live exam, error and recovery layouts are not wrapped. |
| Coming Soon | `resources/views/launch/index.blade.php` matches the supplied prototype and uses the existing Admin → Coming Soon countdown setting. With no override the fallback is 5 January 2027, 9:00 a.m. Asia/Dhaka. The page retains its own shell. Countdown expiry is not a route-mode change. The legacy signup endpoint and records are retained; the prototype does not display an inline signup form. |
| Newsroom vs. Insights | `/newsroom` is the redesigned combined News & Insights feed. The standalone Insights listing and reader retain their previous body design; their regular guest shell is shared. No separate What's New route was present in the donor. |

## 2. Data and access

- The source package does not include live credentials, private uploads, databases or generated build output. Install from the packaged lockfiles and retain the target environment and persistent storage.
- Relative to the original main project, five additive migrations cover Challenge privacy and drafts, Community discussion controls, Newsroom classifications, Newsroom anonymous comments, and Growth workspace data. The Coming Soon and shared-shell changes add no further migrations. Check the target database's migration history before staging.
- Challenge drafts and private responses, anonymous Community notifications and profile search visibility were explicitly checked. Account email edits go through the verified account flow. Verify the same with staging identities and production-like roles.
- The signed-in notification page is `/dashboard/features/notifications`, reached through the bell and “View all notifications.” The bare `/notifications` path is not a page.

## 3. Verification and limitations

| Check | Recorded result |
|---|---|
| Production frontend build and TypeScript | Passed; verified the homepage stylesheet in the build manifest. |
| Homepage visual protection | Original and merged compiled pages matched pixel for pixel at 390px and 1440px on cold load and after returning from Newsroom, using controlled fixtures. |
| Coming Soon reference | 14 visual comparison cases; countdown, transitions/animations, hover and link behavior checked. Admin date update verified through Laravel. The prototype comparison uses the prototype date; a saved override intentionally changes countdown values. |
| Public/member browser checks | Public layouts checked at phone and desktop widths; separate signed-in and authentication checks exercised redirected and dedicated shells. See the companion matrix for coverage and limits. |
| Integrated Laravel suites | Launch mode: 15 passed / 945 assertions. Normal mode: 11 applicable passed / 276 assertions, 4 launch-only skips. |
| Shared-shell React checks | 4/4 passed for route mounts, active state, shared components and dedicated layout boundaries. |
| Route parity | 607 normal-mode and 608 launch-mode declarations, unchanged from the Design Merge. The preceding design merge preserved existing route identities and added 12. |
| Full regression status | Not universally green: broader inherited suites contain baseline failures and old-markup expectations. Recorded coverage did not exercise live PostgreSQL/Redis, payments, outgoing mail/OTP or real AI providers. |

## 4. Staging exit criteria and rollback

1. Stage the exact full source in a clean release directory. Install locked dependencies, build assets and verify the manifest. Back up the staging database, then review and apply only pending migrations.
2. Test both modes after refreshing configuration and view caches. In normal mode, `/` is Home and `/coming-soon` is the launch preview. In launch mode, `/` serves Coming Soon, `/home` serves ordinary Home and `/coming-soon` redirects to `/`.
3. Save a test date in Admin, verify public countdown and expiry, then restore the approved Dhaka date. Confirm launch mode independently. Test CMS menu/footer visibility and direct public deep links.
4. Run the page matrix with sanitized, production-like PostgreSQL data and representative guest, member and admin roles. Exercise queues and integrations in test configurations. Resolve or explicitly record inherited failures before approving production.
5. Keep the previous known-good artifact and a DB snapshot. Do not restore code that ignores private or anonymous fields after newer protected records have been written. Pause affected writes, preserve the schema and fix forward unless a separately reviewed recovery plan protects data created after the backup.

## Evidence in the source package

`docs/PMwaypoint-Fully-Merged-QA.md`, `docs/PMwaypoint-Fully-Merged-Manifest.json`, `docs/PMwaypoint-Coming-Soon-QA.md`, and `docs/PMwaypoint-Design-Merge-QA.md`. The older `docs/frontend-redesign/` audit and matrix are historical. Where the earlier design-merge report lists bare `/notifications`, use the canonical member route above.
