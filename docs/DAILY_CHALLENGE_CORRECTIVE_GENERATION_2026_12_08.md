# Daily Challenge corrective generation

This update extends the generation template v3 workspace flow without changing the database schema or installed packages.

- A confirmed structural or semantic generation failure can queue a fresh corrective request. The existing AI & fallback retry setting is pinned in the original brief and capped at two corrective requests (three total attempts). Zero disables corrections. Legacy/manual transport recovery is separate.
- Each correction uses the same draft, assigned focus, difficulty and template snapshot; only trusted diagnostic codes become additional instructions. A confirmed output truncation raises the allowance to 5,000 tokens. Successful first attempts do not add provider calls.
- Each attempt is admitted and metered independently, preserving queue timeouts, budget reservations and actual spending. An admission failure stops correction. Safety rejections and ambiguous provider outcomes are not automatically corrected.
- On exhaustion, structurally valid screened candidates remain private and require editorial approval; if no valid candidate is available, the draft fails. Run history retains the specific diagnostic and terminal reason. Existing publication checks reject unapproved v3 drafts that failed verification or whose saved template changed.
- Test batches of 1-5 remain isolated from production publication. Existing published challenges are not replaced or overwritten.

## Verification and deployment

From the project root:

```sh
php artisan optimize:clear
php tests/Regression/DailyChallengeTemplateCheck.php
node --test tests/Regression/dailyChallenge*.test.mjs
php artisan test --filter=DailyChallengeWorkspaceSettingsTest
npm run build
php artisan queue:restart
```

Use the existing supervised editorial worker; if using Horizon, restart via `php artisan horizon:terminate` instead. Do not start an additional worker unnecessarily. No migration is required for this update.

Local verification in the delivery environment: 20 standalone contract assertions and 30 Node regression tests passed; PHP syntax and TSX transpilation passed. Full Laravel feature tests, a dependency-backed frontend build and live OpenAI generation remain pending because installed dependencies and the live connection were unavailable. Verify a single draft, a five-draft batch, successful correction, exhausted correction, budget rejection and unchanged publication behavior using a test database and the configured AI connection before production release. Inspect the run history, actual usage and final draft status. Do not introduce intentionally invalid production challenges.
