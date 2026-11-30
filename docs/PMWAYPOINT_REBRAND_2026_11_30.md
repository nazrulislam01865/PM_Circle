# PMWaypoint — platform rebrand and centralized branding

## Scope

The product display name is **PMWaypoint**; new source identifiers and asset names use `pmwaypoint`. The existing ITQAN byline is retained. No client-supplied logo was present in Archive 9(1).zip, so a new blue waypoint-style symbol, source SVG, PNG, multi-size ICO and Apple touch icon are supplied as replaceable defaults.

### Admin operation

Open **Administration → Site branding** (`/admin/branding`). Upload a logo (PNG, JPEG, WebP, max 2 MB, 32–2048px) and/or a square PNG favicon (32–512px, max 512 KB), select symbol with name or complete wordmark, and save. Each asset can be restored independently. Footer control retains its own layout, visibility, links and byline, but its duplicate logo/name fields are no longer editable. Existing footer-specific logo assets are not deleted. Favicon updates on full page loads and navigation; a browser may retain pinned icons until a refresh. Email clients may block remote images; the new brand name remains readable as text.

### Implementation

- `app/Support/Admin/SiteBranding.php`: cached global identity, existing `home_page_contents` singleton `site_branding`, safe same-origin asset paths.
- `app/Http/Controllers/Admin/SiteBrandingController.php`, `app/Http/Requests/Admin/UpdateSiteBrandingRequest.php`, `routes/web.php`: admin-only access, raster file validation, revision checks, atomic saves, unique upload names and cache invalidation. Failed uploads are cleaned up; previously published assets are retained so old email/website URLs do not break.
- `resources/js/components/pm/Brand.tsx`, `app-logo.tsx`, `app-logo-icon.tsx`, `FooterIdentity.tsx`: shared artwork for public, member and administration layouts, fallback and responsive wordmark sizing.
- `resources/js/pages/admin/SiteBranding.tsx`, `resources/js/layouts/admin/AdminLayout.tsx`, `resources/css/pm-branding.css`: shared admin UI, preview, validation, upload and reset.
- `resources/views/app.blade.php`, `HandleInertiaRequests.php`: dynamic favicon and Apple touch icon, shared props.
- `resources/views/mail/brand-logo.blade.php` and HTML mail templates; certificate print page: shared artwork and updated brand name.
- Rebranded maintained source text, UI, email subjects, prompt defaults, generated download filenames, source comments and maintained text documentation. Updated the course-import workbook text and comment authors. Internal config is now `config/pmwaypoint.php`; shared base stylesheet is `resources/css/pmwaypoint.css`; admin command class is `SetPmWaypointAdmin` (existing `pm:admin` command signature retained).
- `database/migrations/2026_11_30_000101_rebrand_platform_content.php`: forward-only, data-only migration for saved admin content and course text. Where current published legal documents and active AI prompts still contain the former name, create new versions with name-only substitutions, retaining historical versions and pointers recorded by existing acceptances/requests. No member-authored posts, answers, payment or subscription data is modified. New signups will use the new legal version where one was created. Review the resulting legal wording after deployment. The migration down method intentionally does not rewrite newer content; back up the database before applying.

### Compatibility boundaries

Do not rename the existing deployed repository, filesystem paths, database/role names, Docker volume names, `PMC_*` env flags, applied migration filenames, existing course slugs, or historical AI idempotency/transaction-lock keys as part of this release. Existing browser preferences have legacy key read fallbacks. Original binary SRS and screenshot references remain historical and unedited. Existing user content and external URLs are not mass-rewritten. Existing infrastructure paths in historic deployment notes remain accurate.

`config('app.name')` and the frontend display title are explicitly PMWaypoint even if the existing deployment `.env` has the former APP_NAME. The configured mail sender name normalizes the old brand. Do not blindly change APP_NAME on a running installation: Laravel may derive SESSION_COOKIE, CACHE_PREFIX and REDIS_PREFIX from it. If changing APP_NAME, first capture and explicitly preserve those current effective values. Keep the existing APP_KEY, DB connection, storage, queues, Redis and OAuth callback settings. No production deployment was performed.

### Upgrade

1. Back up database, environment file, and existing public storage. Deploy the new source with git renames (or, when copying over an old installation, remove obsolete files `config/pm-circle.php`, `resources/css/pm-circle.css`, and `app/Console/Commands/SetPmCircleAdmin.php`). Do not delete data directories or existing storage.
2. `composer install`, `npm ci`, `npm run types:check`, `npm run build`.
3. `php artisan optimize:clear`, `php artisan migrate --force` (production), and `php artisan storage:link` if the public link is missing. Preserve existing storage link if it is valid.
4. `php artisan queue:restart`; restart long-running workers as required by the existing deployment setup. Review Terms/Privacy and live AI settings.
5. Run `php artisan test --filter=SiteBrandingTest` and `php artisan test --filter=SiteFooterManagementTest` in the installed environment. Check public/member/admin headers, mobile sidebar, footer, favicon, mail and certificates after upload and reset. The source ZIP intentionally excludes stale `public/build`, cached service manifests and debug snapshots; fresh build is mandatory.

### Verification

626 PHP files syntax-checked; 746 TS/TSX files syntax-transpiled without syntax errors; 22 targeted Node source regression checks passed. Default PNG, ICO and Apple icon verified with Pillow; workbook reopened using openpyxl and checked as a valid ZIP. The three new Laravel feature tests cover authorization, upload/reset and validation, but Laravel integration tests, full TS type checking, production build, live database migration and real browser rendering were not executed: the input archive has no vendor/node_modules, Composer is unavailable here, and the installed PHP lacks the project database drivers. No claim of end-to-end verification is made.
