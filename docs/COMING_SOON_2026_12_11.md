# PMwaypoint — coming soon page integration

## Scope

This is the first, isolated launch-page implementation. The existing homepage (`/`, route name `home`) and every existing application URL are unchanged. Open `/coming-soon` directly to review the page. There is deliberately no navigation link from this preview to the application, no global layout changes, and no root-level cutover or `/home` prefix yet. The separate routing/deployment transition should occur only after compatibility testing. The preview carries `X-Robots-Tag: noindex, nofollow` and is not an access-control boundary.

The supplied `PMwaypoint-coming-soon(1).html` remains the visual source for the dark palette, artwork, copy, icons and page composition. The revised layout uses the canonical `resources/css/pm-design-tokens.css` directly in the independent Blade view, including the 90% public reference rail, Inter font stack, typography, spacing and control dimensions. The hero stays centered at its original aspect ratio, with a viewport-height limit on desktop. The countdown, features, notification section and footer share the public rail. The grid is three columns on desktop, two on tablet and one on mobile. The square controls and approved colors are retained. The view does not boot Inertia or Vite. It uses the same Inter stylesheet as `resources/views/app.blade.php` with system font fallback; offline QA uses the fallback. The shared token CSS is inlined using the existing resume-view convention to avoid a separate build or application CSS bundle. This adds the canonical token sheet to the HTML response, but keeps a single source of truth. Enable standard HTTP compression on the server. No new dependencies or AI requests are introduced.

## Files

- `routes/web.php`: includes the dedicated `routes/launch.php` file. Adds protected GET and PUT `/admin/coming-soon` routes. Existing routes are unchanged.
- `routes/launch.php`: GET `/coming-soon` and POST `/coming-soon/subscribe`. Standard web session and CSRF middleware remain enabled; only application-specific appearance, navigation and visibility middleware is excluded for these isolated routes. Submission throttling is 5 attempts per 10 minutes with an independent rate-limiter prefix.
- `config/launch.php`: launch date configuration (default `2027-01-01T00:00:00+06:00`).
- `app/Http/Controllers/PublicSite/ComingSoonController.php`: standalone page and subscription endpoint, atomic duplicate-safe insertion, friendly failure handling, no public caching of session-bearing HTML.
- `app/Http/Requests/PublicSite/LaunchSubscriptionRequest.php`: required bounded fields, normalized email, honeypot and validation.
- `app/Models/LaunchSubscriber.php` and `database/migrations/2026_12_11_150000_create_launch_subscribers_table.php`: independent subscriber records with unique email and optional notification timestamp.
- `resources/views/launch/index.blade.php`: project-aligned launch design with Laravel CSRF and fallback form handling.
- `public/launch/coming-soon.css`, `coming-soon.js`, `hero.webp`: isolated assets.
- `tests/Feature/Launch/ComingSoonTest.php`: feature coverage for routing, isolation, duplicate submission, validation, honeypot, fallback and throttling.

## Install on the existing checkout

Use the patch archive, not a replacement of the working project. Back up/commit existing changes first and review the patch against your latest branch. Keep the existing `.env`, `APP_KEY`, storage, database and deployed frontend build. No new Composer/NPM dependency is introduced. Do not overwrite existing production data or replace the server's project directory.

From the project directory after applying the patch:

```sh
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan migrate:status
php artisan migrate
php artisan route:list --path=coming-soon
```

If required, set this optional value in the existing `.env`:

```dotenv
COMING_SOON_LAUNCH_AT="2027-01-01T00:00:00+06:00"
```

Use a correctly configured local environment with the existing Composer dependencies installed. The public preview still does not require a frontend build, but the new admin React page and sidebar entry require `npm run build`. If the previous launch module is already installed and its subscriber migration has run, this admin update needs no new migration. On a production deployment, first back up the database, inspect the pending migrations, and run `php artisan migrate --force` only after approving all pending migrations. Refresh config, route and view caches with `php artisan config:cache`, `php artisan route:cache`, `php artisan view:cache` after verifying the feature. No Nginx routing changes are needed for this preview.

Open `https://pmwaypoint.com/coming-soon` after deployment or `http://localhost:8000/coming-soon` when using the local artisan server. Root `/` still displays the existing homepage.

## Subscriber handling

The form submits only on user action. Email is normalized before validation; a database unique index prevents race-condition duplicates. Duplicate subscriptions return the same success message and do not overwrite existing names or professions. A subscription is not a user account, AI request, or payment. No emails are automatically sent. Data is for launch notifications only. Use existing authorized database/server access to inspect the count:

```sh
php artisan tinker --execute='dump(DB::table("launch_subscribers")->count());'
```

The protected admin page now lists subscribers in pages of 25. CSV export and launch-email campaigns have not been implemented. Do not expose the subscriber table publicly. Define retention and an authorized announcement process before collecting live subscriber data. Rate limiting and honeypot are basic anti-abuse controls; consider existing CAPTCHA integration if the public form experiences abuse.

## Verification

Completed in the artifact environment:

- PHP syntax checks on the changed/new PHP files; JavaScript syntax check.
- Revised browser-only fixture verified at 1672, 1440, 1024, 768, 390 and 320px. All six passed the canonical rail width and section alignment assertions, responsive grid column checks, no overflow and no initial JavaScript errors. The approved artwork and copy are unchanged; layout is intentionally no longer pixel-identical to the narrow original prototype. External fonts were disabled for reproducible offline checks.
- Checked nine feature cards, eight AI-assisted and one core card; no horizontal overflow at tested widths; no JavaScript errors on initial rendering; countdown and filter interactions generate no network requests; countdown stops at zero.
- Mocked form endpoint responses for HTTP 200, 422, 429, 419 and 503; verified friendly feedback, retained inputs on errors, cleared inputs on success and CSRF field inclusion.

Not completed: actual Laravel HTTP requests, migration execution, PostgreSQL persistence, full application regression tests, or production deployment. The input archive has no `vendor/` or `node_modules/`; the available PHP CLI also lacks the project's required extensions. Run the provided tests in a configured local/test environment (never against production):

```sh
php artisan test --filter=ComingSoon
php artisan test --filter=HomeNavigationTest
php artisan test
```

Additionally test a genuine browser submission, verify the subscriber row, check duplicate submissions, and inspect Laravel logs. Do not proceed with the root cutover until those checks pass.

## Reversal and next phase

No need to remove the page or subscriber data when the launch ends. Remove/disable only the dedicated route registration if the preview is no longer needed; preserve the subscriber table until an approved retention policy permits deletion. Do not roll back the migration merely to hide the page because rollback drops the subscriber table. Moving all existing application URLs under `/home` is a separate change that requires a route/navigation, authentication, callback, signed URL and asset audit, followed by regression testing and a coordinated cutover.

## Admin-managed launch date and notification requests

Open **Admin > Website & navigation > Coming soon** (`/admin/coming-soon`). Choose the launch date and time in Asia/Dhaka (BDT) and save. The public date and countdown use the same timestamp; already-open public tabs reflect the edit on refresh. Countdown reaching zero does not enable or disable any routes. Past dates are allowed for a completed countdown. The environment setting is the initial fallback only; the database setting takes precedence once saved.

The setting uses a unique `coming_soon_launch` key in the existing `home_page_contents` configuration table, with revision and updated-by metadata. No existing content key is overwritten. Public rendering now performs one indexed settings lookup (excluding session infrastructure); no polling, cache invalidation lag or new dependencies. The existing subscription endpoint is unchanged and saves requests in `launch_subscribers`. The admin table shows name, profession, email and submitted time, newest first, 25 rows per page. Access requires an active verified administrator through the existing middleware. The admin response is private/no-store.

After applying this admin update, run `php artisan config:clear`, `php artisan route:clear`, `php artisan view:clear`, `php artisan migrate:status`, and `npm run build`. If the original subscriber migration has not been applied, review pending migrations and apply them. Run `npm run types:check` and `php artisan test --filter=ComingSoon` in a configured test environment.

New tests cover date persistence, validation, matching public date and deadline, admin permissions, actual form persistence and paginated visibility. PHP lint and TSX transpile syntax checks passed in the artifact environment. The Laravel integration tests and full frontend build were not run because installed dependencies are absent; PHP CLI lacks PDO database drivers. No production deployment has been performed.
