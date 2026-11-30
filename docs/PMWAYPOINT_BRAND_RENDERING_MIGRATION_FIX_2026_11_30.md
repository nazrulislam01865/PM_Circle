# PMWaypoint logo rendering and pending rebrand migration correction

## Root causes
- The uploaded 1250 x 264 PNG is complete horizontal artwork, but the saved symbol mode put it into a square icon slot and rendered a separate name/byline beside it. The old brand title also exceeded the available admin sidebar width.
- The pending migration selected `id`, `title`, `summary`, `overview`, and `presentation` but read `objectives`, `outline`, and `lessons` too. These columns exist in the original course migration. This is a query projection issue, not a missing database column.

## Changes
- `resources/js/components/pm/Brand.tsx`: shared brand presentation displays uploaded logo alone; default symbol keeps generated text. Compact sidebar uses uploaded favicon if available, otherwise contains the full uploaded artwork in the available space.
- `resources/css/pm-branding.css`, `resources/css/app.css`: independent wordmark sizing, shrink-safe sidebar layout, fixed collapse-control space, light logo backing on dark footers, consistent previews; import follows legacy layout rules.
- `resources/js/components/dashboard/DashboardSidebar.tsx`, `resources/js/components/app-logo-icon.tsx`, `resources/js/layouts/auth/auth-card-layout.tsx`, `resources/js/layouts/auth/auth-split-layout.tsx`: compact identity and shared artwork.
- `resources/js/pages/admin/SiteBranding.tsx`: actual shared identity preview, equal-height preview panels, no mode selector; upload the complete brand artwork. Existing upload/reset, validation and permissions remain.
- `app/Support/Admin/SiteBranding.php`, `app/Http/Controllers/Admin/SiteBrandingController.php`, `app/Http/Requests/Admin/UpdateSiteBrandingRequest.php`: effective custom artwork is always wordmark, including old symbol-mode records; old clients can still submit logo_mode. No settings row rewrite or reupload required. Cache key advanced to v2.
- `resources/views/mail/brand-logo.blade.php`, `resources/views/mail/signup-verification-code.blade.php`, `resources/views/mail/password-reset-link.blade.php`: same standalone uploaded identity, no duplicated email header name.
- `database/migrations/2026_11_30_000101_rebrand_platform_content.php`: course projection constructed from the exact field lists used for text and JSON updates; null text/JSON handled. Original filename preserved so failed migration can be rerun. No schema change, no fresh migration, no rollback, no user content changes.
- `tests/Regression/siteBranding.test.mjs`, `tests/Feature/Admin/SiteBrandingTest.php`, `tests/Feature/Admin/RebrandPlatformContentTest.php`: regression coverage.

## Verification
- PHP syntax checks for the changed PHP files and tests passed.
- TSX transpile syntax checks for six changed TSX files passed.
- 14 targeted branding, member sidebar icon and public header source tests passed. Including member sidebar persistence tests: 17 passed, one pre-existing failure (legacy access expression assertion, absent in original upload).
- Actual migration executed twice in an isolated strict in-memory query adapter with fixtures for all affected tables: seven course fields, nullable presentation, protected URLs, settings exclusion, historical versions and idempotence passed. This is not a real database integration test.
- Chromium representative component markup plus project CSS checked at 320, 390, 768, 1024, and 1440 px using the actual uploaded logo; no logo overflow or control overlap; dark footer backing and absence of duplicated copy verified. This is not a full Laravel browser run.
- Laravel integration tests and production build could not run without vendor and node_modules. The ZIP excludes stale compiled frontend assets, cached bootstrap files, runtime logs, sessions, devtools snapshots and machine-specific public/storage symlink. Uploaded logo image retained at original storage path.

## Upgrade
Back up your database and storage first. Overlay project source on existing installation, retain `.env` and all existing storage, and do not delete the existing database. Run `npm ci` if dependencies need refreshing, then `npm run types:check`, `npm run build`, `php artisan optimize:clear`, `php artisan migrate`, `php artisan optimize:clear`, and `php artisan queue:restart`. The pending migration should run normally. `php artisan storage:link` is only needed if missing (your prior command succeeded). Do not run migrate:fresh, reset, or rollback. Restart long-running processes if applicable. Hard refresh the browser. For an icon-only collapsed sidebar, upload a square favicon via Site branding; without one, the full logo is contained rather than cropped.
