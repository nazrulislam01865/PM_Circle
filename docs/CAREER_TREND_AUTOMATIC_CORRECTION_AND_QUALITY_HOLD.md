# Career Trends: automatic correction and evidence enrichment

## Scope and root cause
Draft 49's screenshot shows 2/2 eligible sources, 75/100 self-assessment versus a configured 80/100 threshold, and evidence from one employer. This is not a token exhaustion issue. Previously research retry waited 15 minutes; rejected report recovery depended on the scheduler, and low-quality but structurally valid and screened reports were thrown away. The previous update also only allowed manual correction for duplicate output.

## Behavior
- A single test-generation action creates the same private draft and starts queued research. No manual source or focus dialog is reintroduced.
- The initial search requests candidates up to the configured maximum, seeks complementary evidence and independent publishers, and respects dates, allowed/excluded domains, tool-call and budget limits. If the first pass finds enough evidence but only one publisher, one optional complementary pass is queued when permitted by the saved policy. Publisher diversity is not a new hard quota.
- Insufficient evidence and definitive retryable research errors schedule the same draft for a short delayed retry (10 seconds multiplied by attempt; 60 seconds for rate limiting), subject to the saved retry controls. The every-minute scheduler provides recovery if delivery is missed. No replay of uncertain provider outcomes.
- Low-scoring or repeated but structurally valid and safety-screened reports are retained encrypted and provider usage is settled normally. A correction job is queued after a short delay when permitted. The report remains in the Drafts list. Correction can request complementary evidence and receives the previous candidate and assessment feedback. Requests are individually metered, and row locks/request IDs prevent duplicate correction admission.
- Generation asks for conclusions proportional to the evidence; narrow reports are acceptable if honest and relevant, not a pretext to inflate the assessment. If corrections run out, a valid candidate is held privately. A below-threshold candidate cannot be approved or released, even if edited. Cover generation is deferred while quality is held. Duplicate approval/release checks remain. Genuine missing evidence, configuration, safety or uncertain provider outcomes remain visible and are not treated as successful publication.
- Saved automatic retry controls are respected (up to 3 automatic attempts per stage). Existing manual retries remain bounded. The maximum source count, source window, AI model, credentials, quality threshold, moderation and approved-only release rules are unchanged.

## Apply
Use the patch from the project root, build the frontend, clear application caches, and restart workers; ensure Laravel schedule:run is invoked every minute and the editorial worker is consuming its configured queue. No new migrations or dependencies.

## Validate
Run these against an installed local test environment, not the production database:

```sh
php tests/Regression/CareerTrendEvidenceCheck.php
php tests/Regression/CareerTrendGenerationCheck.php
php tests/Regression/ProviderSafetySmoke.php
node --experimental-strip-types --test tests/Regression/careerTrendResearch.test.mjs
php artisan test --filter=CareerTrendResearchTest
php artisan test --filter=CareerTrendWorkspaceTest
npm run build
```

Feature tests added for 75/80 correction with stronger evidence, duplicate job admission, and the approval hold. In the supplied environment Laravel vendor and frontend dependencies were absent; integration tests and live API generation were not executed. Source-level checks are not evidence of successful live generation. Production acceptance: one click, automatic progress across research and correction, no intermediate Failed status, approved-only release after threshold and source checks, truthful terminal status if no safe report can be generated.
