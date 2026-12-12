# Daily Challenge test draft submission

Based on Archive 2(9).zip. The actual live cause of the reported click is unknown without application records. Source inspection identified two visibility problems: test admission relied on an Inertia visit while the list is periodically reloaded, and failed test drafts were excluded even in the Test drafts filter. Admission failures roll back draft/request creation by design.

The test button now submits to the same authenticated and throttled route with JSON/CSRF headers, shows Submitting, renders validation errors, and receives a 202 receipt containing the existing/new draft ID. A lost response retains the same submission key for a retry while the page remains open. The existing transaction, settings lock, provider/model selection, budget admission, after-commit queue dispatch, manual draft workflow, review, cover, release and permission logic are unchanged. The test filter includes failed test drafts; the ordinary All drafts and Failed tabs keep their existing scopes. No new queries (the existing replay existence query now retrieves the ID), migrations, dependencies or AI calls are introduced.

Apply from project root, clear cached configuration and rebuild frontend. Run the feature test with a dedicated test DB. Keep the AI editorial worker running. Check the run/draft IDs and error codes in the existing admin history or database if generation itself fails. No credentials or payloads are needed for diagnosis.

Verification: PHP syntax (2 files), TypeScript transpilation (1 file), seven targeted source regression checks passed. Full Laravel feature tests, frontend build and live provider calls were not run because dependencies and live credentials/database are unavailable.
