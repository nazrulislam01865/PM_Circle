# Career Trends: structured research reliability fix

## Observed failure and scope
Draft 2502 showed 22 returned links, 1 of 2 required sources retained, and 1,151 of 8,192 output tokens. The research request previously asked for JSON only in its instructions, then decoded a concatenation of message text. A completed response with malformed JSON could therefore lose all otherwise complete candidate rows. The screenshot does not reveal the actual raw provider response. The separate `output / classifier_denied` report-generation failure is a safety decision, not an API permission error.

## Changes
- Native Responses web search requests a strict JSON schema with URL, title, page date and description. The assigned model, provider, credential, token/cost limits and administrator source policy remain in force. The request seeks a bounded surplus of candidates and focuses retries on new URLs and the missing evidence count.
- A definitive HTTP 400 unsupported-format error permits the next eligible retry for that draft/model to use JSON object mode, not unrestricted prose. Authentication, schema bugs, safety refusals and ambiguous outcomes do not trigger that compatibility fallback. Every provider request remains individually metered.
- Parse output messages independently. Accept legacy arrays, structured envelopes, a single explicit JSON fence, and fully decoded rows before a malformed tail. Do not manufacture dates, summaries, or links from bare search results. Each row still passes existing URL provenance, domain, date, deduplication and minimum-source checks. Refusal or content filtering blocks evidence from that response and does not auto-retry.
- Career-report input and output screening receive explicit professional editorial context and structured data, while the independent safety decision remains mandatory when enabled. Genuine safety rejections remain blocked. This is a clarification, not a guarantee that every benign report will pass the classifier.
- Admin details distinguish candidate count, format recovery, provider format incompatibility and research safety refusal. Existing approval and release controls remain intact.

## Database / compatibility
No migration, new dependency, API key, model override, new external service, or hardcoded report data. Existing source IDs, settings, queue names, budgets and publication rules are retained. AI-reported dates and paraphrases remain research evidence, not independent human verification. The source policy is not automatically weakened.

## Validation performed in the supplied archive
- All 411 application PHP files passed syntax lint; changed feature test also passed syntax lint.
- Dependency-free PHP: 39 evidence/parser checks, 19 safety assertions, 20 generation checks passed.
- Targeted Node Career Trends research, settings and report-parity tests: 20/20 passed using Node 22.16 with `--experimental-strip-types`.
- Full Career Trends Node selection: 23/24 passed. The single existing failure is a stale assertion in `careerTrendAutomation.test.mjs` expecting `scenarios()` in the Daily Challenge controller; the supplied original uses `scenarios(includeTests: true)`. It was not changed because it is outside the requested scope.
- Added Laravel HTTP-fake feature tests for strict schema, compatibility retry and refusal. Not executed here: Composer/vendor and PHP database extensions are absent. Frontend dependencies are absent; the Vite build and live provider request were not run.

## Apply to the existing project (recommended)
Back up or commit the current code before extracting the changed-files patch into the existing Laravel root. Do not replace production `.env`, storage, database, or other configuration. Use the project's supported Node version. Run:

```bash
php artisan optimize:clear
php tests/Regression/CareerTrendEvidenceCheck.php
php tests/Regression/ProviderSafetySmoke.php
php tests/Regression/CareerTrendGenerationCheck.php
node --experimental-strip-types --test tests/Regression/careerTrendResearch.test.mjs tests/Regression/careerTrendReportParity.test.mjs tests/Regression/careerTrendSettings.test.mjs
npm run build
php artisan test --filter=CareerTrendResearchTest
php artisan queue:restart
```

Use the configured test DB, never the production database for `php artisan test`. On production deploy the built assets together with source changes, clear/rebuild application caches according to the existing deployment process and restart the editorial queue workers (or terminate Horizon if that is the queue manager). No migration is required by this patch.

## Acceptance on the live configured connection
1. Open Career Trends setup; keep the existing market, date window and minimum source count. Confirm saved model and permissions.
2. Open failed draft 2502 and retry if it is still eligible; otherwise create a new test draft. Existing eligible evidence is reused for the same unchanged research policy. A draft at its existing retry cap requires a new draft; do not reset retry counters directly in SQL.
3. Verify research returns structured candidates and at least the configured number passes source policy. If there are genuinely insufficient fresh eligible sources, the report must remain held; review actual rejection reasons rather than lowering safeguards automatically.
4. Verify generation passes independent safety checks and configured quality validation, then reaches Ready for review. Verify approve and release separately, including existing cover-image requirements.
5. Verify report links and geographic claims manually before release. Confirm run history and cost ledger reflect the actual provider calls.

This update addresses the identified source-code defects, but live success depends on the assigned provider/model capability, available qualifying evidence, and safety/quality decisions. No claim of a successful production run is made.
