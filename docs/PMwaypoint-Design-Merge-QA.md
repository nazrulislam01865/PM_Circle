# PMwaypoint design merge: coverage and staging notes

## Comparison basis

- **Destination:** `main project.zip` (SHA-256 `2c86db19fdcecf629b70dfb944bb2d8d2f773f99325269bc5a672d32f19db141`).
- **Design donor:** `new design.zip` (SHA-256 `6a046544455f75476f39015bad6c5d62deef68113b99f54a6ed73b1836c4c213`).
- Coverage below records source and route comparison against these two inputs. “Ported” means an implementation exists in the candidate, not a claim of pixel-perfect rendering, runtime test success, or production deployment. This is one Laravel/Inertia React app, not a combination with earlier deliverables. Routes are relative to the app mount; a coming-soon deployment may use `/home` in front of them.

## Screen and route coverage

| Surface | Route or source | Disposition |
|---|---|---|
| Homepage and default signed-in arrival | `/`, `public/Home.tsx`, default `/dashboard` | **Preserved from main.** Homepage controller, page, header, footer, Community preview, stylesheet entry, and shared legacy Community primitives retain main versions. No donor member-home variant at `/?view=growth-home`. My Growth is explicit and its styling is scoped to Growth pages. |
| Daily Challenge list and detail | `/daily-challenge`, `/scenarios`, `/scenarios/{slug}`, member challenge list | Ported Growth cards, list and reading views; question responses use persisted draft and visibility controls. Shared reaction/catalog changes are adapted rather than replacing the homepage widgets. |
| News & Insights list | `/newsroom` → `newsletter/Index.tsx` | Ported Growth Newsroom, including editorial filtering and saved/latest views. Uses the existing Newsletter store, not sample data. |
| News & Insights detail | `/newsroom/{slug}`, legacy `/newsletter/{slug}` → `newsletter/Show.tsx` | Ported Growth reader/cards/discussion; existing published issue and revision remain authoritative. Added owner comment-management routes and real cover fallbacks. |
| Direct Insights | `/insights`, `/insights/{slug}` → `trends/Index.tsx`, `trends/Show.tsx` | **Design unchanged:** the two inputs contain the same direct Insights pages; they are separate from the redesigned News & Insights feed. Shared engagement/interaction changes are separate from the design. The donor's legacy draft guide references a prototype HTML that neither archive contains; no speculative redesign was added. |
| Community list, post and saved posts | `/community`, `/posts/{post}`, `/saved-posts` | Ported the donor list, post and saved screens, with real filters, compose, discussion actions and moderation. Authenticated/rate-limited routes cover discussion settings, highlight and edit. Growth-specific components replace donor edits to legacy files used on the homepage. |
| Sign-in, signup, reset and verification styling | `/login`, `/register`, `/join/step/*`, password-recovery routes | Ported the shared donor auth frame/layout and signup completion. Keeps existing authentication and verification semantics; did not add an unconfigured social sign-in provider. |
| My Growth and notifications | `/dashboard?growth=overview` and its activity/progress/saved/milestones tabs; `/notifications` | Ported private workspace and notification designs. Habit changes use the authorized Growth endpoint. The explicit query preserves the main app's default `/dashboard`. |
| Member profile and unavailable state | `/members/{member}` | Ported visible and unavailable member-page designs, using server-filtered profile visibility and audience-aware Community data. |
| Profile controls and optional setup | `/settings/profile`, `/settings/profile/setup`, `/settings/profile/growth/{section}` | Ported settings/editor, optional setup, and scoped profile controls. Existing resume and account flows stay available. |
| Account settings | `/settings/account` | Ported Growth presentation and the authorized account email update; existing account/payment methods remain in the application. |
| Search | `/search` | Ported Growth search across published challenges, Newsroom, public Community and permitted profile fields. Search URLs use the active application prefix. |
| Membership | `/membership`, `/pricing?view=membership` | Ported the member and guest Growth views; plain `/pricing` still shows the original pricing/checkout page. Membership uses the real plan data. |
| Help and legal | `/help-center`, `/privacy`, `/terms` | Ported the help presentation and shared privacy/terms design with the application's existing support and legal content. |
| Admin Newsroom review | Existing Newsletter review editor | Ported the donor's editorial type and geography fields. This is the only donor admin screen design delta; the rest of the main admin is not replaced. |
| “What's New” | No donor page, route or navigation destination with this name | No separate route was invented. The donor's current-content treatments are in the Newsroom and Growth screens above. |

## Dependencies and staging

- Keep the original main homepage stylesheet and fonts. Added Growth style sheets/fonts are wired through the Growth layout or the corresponding page components. Regenerate the Laravel Wayfinder artifacts with the project's normal build after applying the merge; archive-specific generated donor stubs are not a design deliverable.
- Stage on a clean copy with dependencies from the project lockfiles. Back up the target database and files. Review pending migrations with `php artisan migrate --pretend`; run migrations and the normal production asset build in staging. Confirm normal and `/home` routes and use non-production AI, email and payment configuration where these are enabled.
- The merge includes **five additive migrations**: challenge response visibility and private drafts; Community comment/anonymity/highlight and discussion controls; Newsroom editorial classifications; Newsroom anonymous comments; and private Growth reading history, habits and milestone definitions. They do not require replacing PostgreSQL or Redis or importing a live database. Existing provider settings and secrets are not part of the design handoff.
- **Privacy-aware rollback:** Once the new build has recorded private or anonymous responses/comments, do **not** switch traffic back to older code that ignores those fields, and do not blindly run `migrate:rollback`. Earlier readers could expose protected content or identities. The challenge migration refuses destructive rollback when protected responses/drafts exist, but other downs can drop anonymity/history columns or tables. Pause affected writes, keep the schema and original records, and roll forward with a privacy-preserving fix. Any alternative restoration requires an approved backup and an explicit plan for writes after the backup, with access checks before re-opening traffic.

## Verification evidence

- Full declared production asset build, including the homepage CSS post-build stage, succeeded for the original and merged copies. Both lockfiles remain unchanged. The homepage entry in each Vite manifest resolves to a real built stylesheet.
- Laravel route lists preserved all **595 normal** and **596 launch-mode** route identities, and added **12** in each mode. Existing route permissions were preserved. Pricing delegates to the original page except for the explicit Growth membership view.
- Local Chromium smoke passed **20/20** checks across 10 updated guest routes at 390 and 1440 pixels; auth passed **12/12** route/viewport checks across both mounts. The separate Newsroom flow passed at both widths, including filtering, charts, related reading, and discussion sorting.
- Focused Laravel tests on isolated SQLite: My Growth, search, membership and help **8 tests / 236 assertions**; Challenge **16 / 361**; Community and Profile **17 / 379**; Newsletter **52 / 882**; homepage **4 / 71**. These groups can overlap and must not be summed as unique tests. The auth PHP comparison had the same 18 passing cases and one existing production-mode 419 on both baselines.
- The broad JavaScript regression suite includes the original package's already-failing tests and checks that enforce the old shell, type tokens or CSS markup intentionally replaced here. It is not an all-green release gate. This handoff is for local review/staging, not production clearance. Live PostgreSQL, Redis, mail, external AI calls and payments were not exercised.

## Package choice

- **Full Source:** the main project plus the merged changes, without dependencies, cached/generated build output, local credentials, or private test data. Keep your own environment and persistent uploads when moving an existing deployment.
- **Changed Files:** wrapper-free project-relative overlay for the **exact main project ZIP above**. The Manifest JSON lists the original SHA-256 and replacement SHA-256 for every path, including generated route typings, and records zero deletions. Extract only into a clean matching copy; don't overwrite another baseline or local changes. Run the normal build after applying. This does not push or deploy anything.
