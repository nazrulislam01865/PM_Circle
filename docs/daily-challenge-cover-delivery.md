# Daily Challenge cover delivery correction (2026-12-09)

## Confirmed archive evidence

The archived Inertia payload for scenario 15 (draft 33) contains the published cover path, and matching 1536x864 WebP files exist in both public and private storage. The admin capture confirms `cover_enabled=true` and cover status ready. The source previously attempted `/storage/<path>` and substituted a tiny generic image on error. No public/storage entry is included in the uploaded archive; whether the symlink exists in the running installation must be checked locally. The generation and publication pipeline does not need to be rerun.

## Implementation

- Retain fast static delivery when available. On failure, use the same-origin `/scenarios/{scenario}/cover/{filename}` endpoint. Catch errors that occurred before React hydration as well.
- The endpoint uses the existing scenario primary key, requires published/closed status and publication time, strict UUID WebP filename, and exact equality with the stored cover path. It serves the public copy or, only for the matching released scenario, the existing private copy. No AI calls, writes or queue dispatches on image views.
- Daily challenges never substitute the blurry generic thumbnail for a missing or inaccessible cover. Non-daily legacy scenario topic fallbacks are preserved.
- No schema change, configuration change or generation retry. The 300px detail height is unchanged.

## Installation and verification

Apply the patch over the current project, preserving `.env`, database and storage directories. Run `php artisan storage:link` if the public link is absent; do not blindly overwrite an existing directory. Run `php artisan optimize:clear`, `npm run build:ssr`, and restart any running Inertia SSR process so it serves the rebuilt bundle. Verify both URLs with curl, then hard-refresh the detail page. For this captured scenario the paths are:

- `/storage/daily-challenges/2d0e9c04-251b-4963-874e-3a97744393a6.webp`
- `/scenarios/15/cover/2d0e9c04-251b-4963-874e-3a97744393a6.webp`

A successful response is HTTP 200 with image/webp. The application endpoint works without the symlink. If both physical files are missing, restore them from backup or use separately authorized recovery; do not trigger another AI request automatically.

## Tests

`node --test tests/Regression/scenarioCoverDelivery.test.mjs tests/Regression/scenarioDetailPrototype.test.mjs tests/Regression/scenarioLibraryPrototype.test.mjs tests/Regression/dailyChallengeCoverLifecycle.test.mjs` (18 passing here).
`php tests/Regression/ImageModelCatalogueCheck.php` (45 passing here).
`php artisan test --filter=ScenarioCoverDeliveryTest` (added; must run locally, Composer dependencies absent here).
`npm run types:check` and `npm run build:ssr` (run locally; TSX transpilation checked here, project dependencies absent).
