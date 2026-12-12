# Résumé AI review reliability and modal update — 2026-12-10

Scope: member résumé analysis and the shared review status UI, based on Archive 2(3).zip. No migrations, new packages, provider/model overrides or credit tariff changes. Existing AI extraction and résumé layout changes remain intact.

## Changes
- The existing input and output safety classifier now receives résumé-specific instructions and structured reference data rather than a second JSON-encoded message. Genuine unsafe content, refusals and rejected outputs still fail closed; no automatic resubmission after an uncertain provider outcome.
- Analysis receives the current server date and evidence-based instructions. Draft context uses labelled text with section-aware length limits, excluding dedicated contact fields, reference entries and project team names. Saved-upload review retains its existing consent flow.
- Provider errors distinguish authentication, quota, output truncation and content filtering. Safe logs record request ID, feature, model, stage and permitted diagnostic reason, never raw CV content or credentials.
- The review modal uses an opaque themed surface, stable backdrop, scrollable content, persistent action area, clear result headings and actionable errors. Removed the redundant review-type dropdown for analysis.
- Polling updates queued/running states, retries transient status-check failures, and pauses on uncertain provider status. Check status does not start a new generation. The current page retains the receipt and request key if the user closes/reopens the modal; a full navigation/reload does not retain this component state. Existing credit settlement and consent checks are unchanged.

## Verification and limits
PHP lint for three changed backend files, ProviderSafetySmoke (23 assertions), focused Node regression suite (13 tests), TS transpilation for four changed TS/TSX files and standalone strict type-check for two helpers passed. Existing broader tests have two unrelated failures in unchanged Career Trends and admin limit-editor assertions. Full Laravel/React build, visual browser testing and live configured-provider review were not run in the sandbox (dependencies and configured provider unavailable). Prior logs did not include the failed review's classifier stage; the exact historic rejection cannot be confirmed. Safety classification may still legitimately reject content. Uncertain provider requests still follow existing reconciliation policy.

## Apply from project root
```
unzip -o ~/Downloads/PMwaypoint_Resume_AI_Review_Patch.zip -d .
php artisan optimize:clear
npm run build
php artisan queue:restart
```
Start the configured asynchronous worker if not already running (Redis/database must be set up and queue retry_after greater than worker/job timeout):
```
php artisan queue:work --queue=ai-interactive,default --tries=1 --timeout=120 -v
```
Run `php tests/Regression/ProviderSafetySmoke.php` and `node --experimental-strip-types --test tests/Regression/resumeAiReviewReliability.test.mjs tests/Regression/resumeWritingSuggestions.test.mjs tests/Regression/resumeQueuedImportReliability.test.mjs`. Verify with actual draft and saved upload, close/reopen during processing, check credit history and long results on small screens. If failures continue, use `grep 'Resume AI review failed' storage/logs/laravel.log | tail -n 10`. No manual credit changes are needed for definitive failed requests.
