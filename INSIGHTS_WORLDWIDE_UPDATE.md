# PMwaypoint — Insights worldwide research and content controls

Apply this overlay to the project supplied as Archive 6.zip. It contains complete replacement files at their project-relative paths, plus a new migration and regression test. No dependencies, environment files, secrets, or unrelated project files are bundled.

## Changes
- Worldwide web research is always used for new admissions. Saved publisher domains are optional suggestions, not an allowlist. RSS is supplemental and retains public HTTPS network safeguards. Job level and publisher exclusions are retired from normalized Insights settings.
- New AI content controls follow the Daily Challenge pattern: topics and keywords, cooldown, similarity threshold, weighted reading depth, report tone and guidance, section prompts, assessment descriptions and points, and image instructions. Existing schedule and centralized model/cover connections are preserved. Five existing assessment dimensions are retained to avoid changing the provider response contract.
- New report admissions reserve a topic using an indexed draft key and a settings-row lock; retries retain the admitted topic and depth. Existing drafts are not backfilled. Cooldown is measured from admission, not publication. Explicit editorial retries can use updated template instructions.
- Report evidence remains subject to freshness, minimum-source, evidence quality and publication safeguards. Worldwide web research requires the existing compatible OpenAI research connection; a non-OpenAI writing connection alone is insufficient. No unrestricted external crawling or new dependencies were introduced.
- Existing cover workflow remains separately queued and metered; image generation is optional. Cover style and size are read when the cover job runs; the report-specific brief travels with its report.

## Apply locally first
Back up or commit your working tree and take a database backup. Extract the overlay at the Laravel project root, review `git diff`, then run:

```sh
php artisan migrate
npm ci
npm run types:check
npm run build
php artisan optimize:clear
php artisan queue:restart
php artisan test --filter=CareerTrend
php tests/Regression/InsightWorldwideContentCheck.php
php tests/Regression/InsightPrototypeScheduleCheck.php
```
Use the project's supported PHP extensions, PostgreSQL, Redis and Node version (at least the lockfile's engine requirements). On production, use the approved deployment workflow and `php artisan migrate --force` only after backup; restart the actual queue workers (or `php artisan horizon:terminate` if Horizon manages them). No deployment was performed.

## Verification in editing environment
23 PHP files passed syntax lint. Two TSX files passed TypeScript syntax/transpilation checks; full type checking and build were not run. Standalone checks passed: evidence 40, generation 33, cover prompt 34, title 10, schedule/source policy 20, new worldwide settings 17 (154 total). Rotation/similarity and some title cases were skipped because mbstring is missing. Full Laravel integration tests, migrations, real AI calls and browser validation were not performed: vendor/Composer and required PHP extensions are unavailable; offline npm install failed due to uncached dependency; local Node is below the locked Vite Plus engine requirement. The legacy suite may contain assumptions about the former publisher allowlist and manual research; focused affected tests were updated but full suite remains to be verified.

## Acceptance checks
Save each Insights AI settings tab and reload. Generate with blank source suggestions, then with suggested domains, confirming external eligible evidence is accepted. Verify topic cooldown and 100% mix validation, selected topic/depth in generated report, section guidance and assessment weights, image disabled/enabled behavior and image instructions, manual retry, scheduling, approval and publishing. Verify AI credentials, metering, queue and error states using a staging environment before production rollout.
