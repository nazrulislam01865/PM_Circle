# Daily Challenge full-page draft review

Based on Archive 3(2).zip.

- Draft review/details now use the existing Insights review layout and sticky action footer.
- The selected draft is addressable using the existing workspace URL with `draft=<id>`.
- Full scenario content and assessment criteria are shown only on the selected review page.
- Existing save-and-approve transaction, release actions, retry rules and scheduling remain unchanged.
- Actual ready cover is streamed from the private local disk through an authorized, feature-scoped image route. Missing, failed and unconfirmed covers have explicit states.
- Manual creation and published challenge expiry dialogs are unchanged.
- The list polling is paused while reviewing a draft; Refresh details is available.
- No new migration or dependency; review reuses the list query constrained to one draft and the existing bounded attempt history query.

Verification: 63/76 Daily Challenge source regression checks pass; all 13 failures also occur in the original archive (73 checks, 60 passed). Three new source checks pass. PHP syntax checks and TS transpilation passed. The new Laravel integration test, full TypeScript check, production build and rendered browser layout were not run because project dependencies and test database are unavailable.

Build: `php artisan wayfinder:generate --skip-database --with-form`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`. Preserve local .env, existing media, database and installed dependencies.
