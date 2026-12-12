# AI optimization - Phases 3 and 4 (incremental delivery)

Baseline: Archive 3(2).zip, with Phase 1/2 request attempts, shared wallet and provider guards already present. Scope: pages 7-11 of the six-phase guide.

## Changes

- Existing bounded PMP/course context, member authorization, private resume/interview results, local extraction, and central credit settlement are retained. No new billing or cache policy. No model, price, credential, prompt or entitlement defaults changed.
- Shared ProviderSafety performs the existing versioned schema validation before output screening for supported contracts. Course adapter uses the same precheck. Trend structured output uses the existing deterministic article contract before screening. Invalid results are never delivered, and already incurred provider usage is preserved. A valid result still requires the existing independent safety checks; execution retains authoritative validation before persistence.
- Trend writing corrections reuse stored eligible evidence. Enrichment is restricted to a held report with low accuracy/credibility scores and remaining source capacity. Those model scores are a heuristic, not independent verification. Recheck source eligibility before admission; stale evidence can trigger bounded refresh. Existing rights, date and domain policy is preserved.
- Report and research output allowances grow only after observed truncation; previous allowance retained within existing ceilings. Safety allowance increases only on confirmed safety truncation. Existing explicit high configuration remains honored.
- Research checks the shared provider guard before opening a usage reservation or consuming the daily search admission. Confirmed rate limits are deferred using the Phase 1/2 backoff and Retry-After. Unknown physical outcomes are not replayed. Sync queues rely on the existing scheduler recovery path for delayed research.
- Automatic Trend cover admission and scheduler recovery exclude duplicate-content holds; quality gate and existing publication policy remain. Corrected, eligible drafts can generate a cover through the existing flow.
- Existing Daily Challenge rubric and correction workflow reused; malformed schema/rubric output is discarded before independent output screening. Valid candidates still require existing safety and template checks. Member assessment privacy, scheduler, existing topic selection, and publication flow unchanged.
- No migration, new dependency, new setting, API key rotation or new service infrastructure. Existing row reads are reused where possible. Cover eligibility adds a correlated primary-key lookup in existing cover queries; no new polling. No extra provider call was introduced by prevalidation.

## Verification

Run from the project root on an isolated test database. Apply this patch over Archive 3(2).zip, not an older release.

```bash
php artisan optimize:clear
php tests/Regression/AiPhase34OptimizationCheck.php
php tests/Regression/ProviderSafetySmoke.php
php tests/Regression/CareerTrendGenerationCheck.php
php tests/Regression/CareerTrendEvidenceCheck.php
php tests/Regression/CareerTrendArticleTemplateCheck.php
php tests/Regression/DailyChallengeTemplateCheck.php
php tests/Regression/SharedAssistantAllowanceCheck.php
php tests/Regression/AiCentralPhase12PolicyCheck.php
php tests/Regression/AiHttpPolicyCheck.php
vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiHttpCooldownTest|AiGatewayIntegrityTest|LessonAiAssistantTest|NanoCourseSafetyTest|CareerTrend|DailyChallenge|InterviewAiReviewTest|Resume'
npm run types:check && npm run build:ssr
```

Confirm phpunit.phase12.xml targets a disposable database (the supplied file names pmwaypoint_phase12_test). No live provider requests should be made by these mocked tests. Do not run RefreshDatabase tests against production.

Executed here: 14 new standalone assertions, 23 provider safety, 33 generation policy, 40 evidence parser, 21 shared allowance, 17 central Phase 1/2 and 13 HTTP policy checks; Daily Challenge template check passed. 63 structured article checks passed with a temporary CLI-only ASCII mbstring shim (not shipped; rerun with native mbstring). All 18 changed PHP files passed syntax validation. New Laravel tests were added but not executed: no installed Composer dependencies or required PHP extensions. Frontend type check/build and provider smoke tests not executed.

## Outstanding acceptance gates

This is an incremental Phase 3/4 implementation, not production certification. Valid Course, Resume, Interview and Trend calls may still use independent text-model safety operations. Do not replace them with a weaker or unverified route merely to meet a call-count target. Equivalent dedicated moderation permission and domain-policy parity require separate verification. No cross-request paid-response cache has been introduced because pricing of a new cache-hit submission is not yet approved. A single combined physical-call budget across multi-stage research, editorial correction, safety, fallback and cover jobs remains outstanding. Existing per-stage caps are preserved. Real ten-reply shared-wallet scenario, private-result tests, full provider HTTP counts, source evidence acceptance, exact-once release and Redis concurrency must pass in the installed environment. No measured latency/cost savings or production guarantee.

Deploy only after the affected test suite and staging smoke tests pass. Drain in-flight AI jobs, deploy source and rebuilt frontend assets together, clear/rebuild configuration cache, restart existing AI workers. Do not erase provider cooldowns or replay uncertain requests to test the patch. No new migration is required by this patch; ensure Phase 1/2 migrations are already applied. Full source ZIP excludes runtime storage and old build output; keep the existing .env, storage and installed dependencies.
