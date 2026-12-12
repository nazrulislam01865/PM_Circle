# Resume import reliability update

## Findings in the supplied archive
- Two actual extraction requests (references 196 and 197) returned HTTP 401 / PROVIDER_AUTH_FAILED on December 10, 2026. A subsequent web request exceeded PHP's 30-second execution limit in the HTTP client.
- The original admin extraction diagnostic used a very small sample; real document extraction ran synchronously and could outlast PHP's web timeout. The analysis/writing test is for a different operation and may use a different credential.
- The old member error message did not distinguish provider rate limits from a concurrent request. A successful diagnostic does not prove sufficient member credits, available workers, or success on a real resume.
- The exact cause of the last screenshot cannot be confirmed without current logs and runtime access.

## Changes
- Member AI extraction is dispatched to the existing interactive AI queue. A member-scoped status endpoint reports queued, running, completed and failed states. Short-lived draft data is encrypted; the job contains no resume text. Queue claims prevent duplicate execution, and expired unclaimed jobs cannot start a paid request.
- Shared extraction request construction and validation between the admin probe and member import; reduced reasoning effort on supported gpt-5-nano family; bounded provider timeout (default 75s, max 100s), 120s job timeout. No hardcoded credential, replacement model or credit price.
- Existing shared credit accounting, authorization, explicit consent and uncertain-provider-outcome safeguards remain. Local parsing has a separate rate limit and does not spend AI credits. The member-facing message distinguishes common failure types and provides a support reference when available.
- Admin test controls aligned, saved settings required, and success/error/loading feedback improved. Import options simplified and review popup now has bounded scrolling, expandable details and visible footer actions. Profile is not changed by import alone.

## Release and validation
See PMWAYPOINT-PATCH-INSTRUCTIONS.txt. A frontend rebuild is required; the full source ZIP excludes stale compiled assets, dependencies, logs, framework cache and local runtime debug data. Keep existing environment and storage in place. No schema change is required. Do not clear the shared cache while jobs are in flight.

If the extraction test reports authorization failure, check or replace the dedicated saved extraction credential; an analysis test does not test that key. Do not replace a working key merely because a member has a credit or queue issue. If a previous timeout left a pending hold, run `php artisan ai:recover` after the running request has expired. Use the existing Admin AI Management > Usage & limits > member > Recent AI requests > Review hold only after confirming the provider outcome; never blindly release unknown requests.

Focused Node regressions: 13 passed, 0 failed. PHP syntax check: 461 files passed. Three changed TSX files passed syntax transpilation. A Laravel feature test for queued import/ownership/duplicate handling was added but not executed: installed Composer/vendor and frontend dependencies are absent, and npm installation did not complete. Full frontend build, browser visual verification and live provider testing were not possible in this environment.

Acceptance checks on target: saved connection probe; AI DOCX and PDF import; local fallback; long summary and many entries at mobile and desktop widths; one debit on success and no debit on confirmed failure; private status endpoint not accessible from another account; no profile write until explicit save.
