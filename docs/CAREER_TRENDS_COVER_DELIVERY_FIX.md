# Career Trends cover delivery and immediate draft row

## Findings from Archive 6

Four distinct 1536x864 WebP files exist under `storage/app/private/homepage`; three have public copies. Captured Inertia responses reference the generated files via absolute `http://localhost:8000/storage/homepage/...` URLs. The uploaded archive contains no `public/storage` link. The public frontend silently replaced failed loads with the same reference photograph. The production storage link and live HTTP response were not inspected.

## Changes

- Report-bound, same-origin image endpoint, matching the Daily Challenge pattern. It serves only the UUID WebP path explicitly referenced by a published report; the public copy is preferred, with the matching private copy as recovery.
- Keep stock photography for legacy/sample reports, but display a neutral missing-cover state for AI reports instead of a misleading substitute.
- Durable queue admission when the final draft is ready, after edits and on approval. Image history and retry actions remain visible. No automatic paid retry of unknown provider outcomes.
- Immediate optimistic test-draft row, reconciled against the idempotent slot returned by the backend. Cover status is accurately shown as waiting for the report until text is ready.
- Remove native approval confirmation; retain explicit approval and backend approval/publication checks.
- Default database/Redis retry_after raised from 90 to 180 seconds, exceeding the existing 120-second image job timeout. If overridden in .env or infrastructure, use a compatible value greater than the worker job timeout.

## Apply

From the existing project root, apply the patch ZIP, then run `php artisan optimize:clear`, `npm run build`, and `php artisan queue:restart`. Run an editorial worker and scheduler if they are not already managed by the environment. Use your existing safe deployment process for production. No schema changes.

For older published reports, existing linked images should display immediately without an API request. Optional recovery: `php artisan career-trends:repair-covers --limit=20`. This does not generate new images by default. `--generate` explicitly permits paid generation of covers that are genuinely absent, using configured image credentials and budget. Unknown/running requests and intentionally assigned covers are retained. A verified published draft association is required. Use `--draft=ID` to target an individual published draft.

## Validation

PHP application lint, TypeScript transpile syntax and standalone URL mapping passed. PHP evidence, report-generation and provider-safety checks passed; 4 duplicate comparisons in the title check skipped because mbstring was unavailable. Targeted Node regression suite: 27/28 passed; the remaining legacy assertion targets an unchanged Daily Challenge controller. New integration test `CareerTrendCoverDeliveryTest` requires installed Laravel dependencies. Full Laravel integration, frontend build and live provider execution were not available here. The existing two-stage research/report generation engine and browser-local comments were not refactored in this change.
