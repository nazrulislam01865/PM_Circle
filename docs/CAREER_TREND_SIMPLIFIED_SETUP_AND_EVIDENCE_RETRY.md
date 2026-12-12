# Career Trends: simplified setup and research reliability

Based on Archive 3(2).zip. Scope is Career Trends only, plus its shared editorial detail response (additional trend-only metadata).

## UI
- Four compact content cards: Topics & audience, Research & source policy, Generation template, Quality checks.
- Advanced options collapse domain restrictions, pricing, source maximum, retry options and citation settings. Missing required pricing and field validation errors expand the disclosure automatically. All existing saved settings and sticky actions remain.
- Optional 60/90-day research freshness selections added; no automatic widening of an existing date window.
- Drafts waiting for a retry show Waiting to retry, evidence counts and reason-specific diagnostics. An eligible waiting or failed research draft can be retried using saved current settings.

## Evidence
- Uses existing configured OpenAI native web-search connection, limits, pricing and budgets. No additional search API, new model, credential or publisher defaults.
- Accepts JSON envelope, legacy array and single fenced JSON. Matches model-reported URLs against provider-returned URLs/citations using only safe tracking normalization. Invalid dates, excluded domains and URLs not returned by the provider are still rejected.
- Search instructions request varied relevant terms and distinguish geographic scope; publisher diversity is a preference rather than an additional hidden admission threshold. Minimum distinct eligible URL count remains required.
- Eligible sources from the same draft accumulate across retries, after freshness/provenance/domain rechecks. Explicit manual retry refreshes saved settings and clears accumulated references if the research policy/target changes. Automatic retries retain the admitted policy, except connection/execution limits resolved at execution. No extra unbounded calls.
- Counts-only diagnostics are stored in the new additive migration. No raw API response, credentials or private input in diagnostic metadata. The old draft's original evidence rejection reason cannot be recovered without its actual response.
- Automatically discovered dates and summaries are AI-reported, not independently verified. Mandatory editor review remains. If genuinely insufficient evidence is available, generation holds; there is no fabricated fallback.

## Apply
Back up code/database, preserve the existing .env and storage, overlay the source update, run `php artisan optimize:clear`, `php artisan migrate`, `npm run build`, `php artisan queue:restart`. Restart editorial workers if necessary and keep the scheduler active. Previous frontend build included in the full source archive is unchanged; rebuild is mandatory.

## Verification performed
- PHP syntax: 10/10 changed/new PHP files including tests.
- TSX syntax transpilation: 2/2 files. Not a full typecheck.
- Dependency-free PHP evidence checks: 13/13.
- Targeted Node regression: 23/24. Remaining failure is the unchanged Daily Challenge WorkspaceController history-call assertion; original archive also lacks the expected call. No unrelated changes.
- Added Laravel feature tests for one-publisher evidence, accumulated evidence, and rejection reasons; not executed (Composer vendor unavailable). Frontend build/browser, PostgreSQL migration execution and paid live OpenAI requests not performed.

Run locally:
```
php tests/Regression/CareerTrendEvidenceCheck.php
node --experimental-strip-types --test tests/Regression/careerTrend*.test.mjs tests/Regression/dailyChallengeSharedConnection.test.mjs
php artisan test --filter=CareerTrendResearchTest
npm run types:check
npm run build
```
Open existing draft #41 after migration and retry if eligible; its first new attempt will show the current diagnostics. If evidence remains insufficient, inspect counts and optionally adjust freshness, topics or search limits through the admin rather than bypass the evidence gate.
