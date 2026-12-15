# Insights editorial configuration correction
Base: Archive 7.zip. Apply as replacement files in the existing project root.

- AI model & editorial prompt is the default subtab; original system prompt, category and tags restored together.
- Existing article type, originality lookback and quality safeguards are back under the advanced disclosure. No duplicate category in topic rotation.
- Generation template contains all cover-image controls, prompt, cover brief/alt text, resolution and existing shared image connection picker.
- Removed custom assessment criteria, weighting, validation and draft-review breakdown. Original built-in quality score and publishing safeguards remain. Old custom rubric keys are ignored on normalization; stored historical assessments are unchanged.
- Worldwide research, optional sources, topic rotation, scheduling and existing AI routing remain unchanged. No new database migration, dependency, query or API call. Apply the previous topic-rotation migration if not already applied.

## Verify locally
Run `npm run types:check`, `npm run build`, `php artisan test --filter=CareerTrend`, `php tests/Regression/InsightWorldwideContentCheck.php`, and `node --experimental-strip-types --test tests/Regression/insightsEditorialConfiguration.test.mjs tests/Regression/insightsSettingsSavedState.test.mjs` (Node 22). Then `php artisan optimize:clear` and `php artisan queue:restart`.

## Verification in this environment
7 PHP files linted, 2 TSX files transpiled, 183 checks in 7 completed PHP regression scripts, 9 Node tests passed. Two additional PHP scripts blocked by missing mbstring; rotation/similarity and some duplicate checks skipped. No vendor/node_modules, full Laravel suite, browser or production build verification. No live calls/deployment performed. Older source-checklist tests were not updated or run as they predate the earlier worldwide-source change.
