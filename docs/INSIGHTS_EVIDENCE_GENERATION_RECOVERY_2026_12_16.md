# PMwaypoint — Insights evidence collection and generation recovery
Date: 16 December 2026
Base: Archive 5(1).zip supplied by the project owner

## Observed incident
- Draft #2539: 1/1 sources, 4 research attempts, 3 actual search requests, 3 writing attempts; final decision was TREND_NEEDS_REVIEW (incomplete/uncertain evidence).
- Draft #2508: 1/2 sources after three research attempts; evidence admission did not meet the configured minimum.
- Draft #2502: 1/2 sources after three research attempts; TREND_SEARCH_INVALID_OUTPUT (no usable structured evidence).
- The archive does not contain those production request records or the corresponding raw provider responses. The application source and screenshot establish the failure stages; the exact upstream rejection/data is not available. The supplied log contains unrelated local/testing records.

## Root causes in the implementation
1. The writer's no-publish and needs-review outcomes shared a single recovery branch that discarded every earlier source, even where an article only required corroboration. A 1/1 source count was therefore not a sufficient writing-quality signal. The search retry received exclusions and old URLs, but no excerpts or editorial decision reason, causing unrelated evidence or recurring gaps.
2. Structured research mode was changed to JSON object mode only after an explicit HTTP schema-capability error. A completed but unusable JSON response could repeatedly use the same failing format.
3. Only draft-specific previously collected evidence and up to two configured RSS entries entered the automated research path. Relevant, current editor-verified sources were not used to supplement shortfalls. The live-search path also unconditionally rejected non-OpenAI writing providers, even when approved stored evidence existed.
4. Source exhaustion was mapped to the same generic no-publish code; the list did not display the already persisted editorial decision reason and failed drafts showed “Waiting for report” as their cover status.

## Updated flow
Research admission -> pinned topic, source policy and approved writer -> native OpenAI search when configured (otherwise, eligible stored sources only for other writers) -> validate exact retrieved URLs, dates and evidence -> supplement with relevant verified/configured-feed evidence if needed -> distinct fresh source minimum -> writer -> validation, safety, originality and quality -> private review -> existing approval/publish workflow.

For NEEDS_REVIEW: keep usable sources, reserve at least one source slot for genuinely new evidence, and provide a bounded excerpt and previous decision reason to the research stage as untrusted data. Do not write again on the same evidence. For NO_PUBLISH: seek a genuinely distinct story and exclude rejected evidence URLs. Existing automatic refresh and 6-attempt manual ceilings are retained. Explicit editor retries use current saved source and writing policy, retaining the pinned topic/depth. A single authoritative source may support a narrow, explicitly attributed report when the administrator has set the minimum to one; unsupported claims and required output/template checks are still prohibited. A second relevant stored source is preferred when there is one, without secretly increasing the minimum.

A definitive invalid research-format result uses JSON object mode on the next eligible attempt for that draft/model. The same provider URL provenance, source date and distinctness checks apply; completed open-page URLs are recognized as provider-returned provenance. No retry of an ambiguous paid request, safety refusal, billing or authentication failure is introduced. No hardcoded API key or model was added.

Non-OpenAI report writing uses stored eligible editor-verified sources and enabled configured RSS/Atom feeds only; no unsupported native-search capability is claimed. OpenAI live research remains the default. Existing source authority, moderation, source freshness, report word count, duplicate checks, quality scores, permissions, budget and publication rules are preserved. No DB migration or new dependency.

## Changed files
- app/Domain/AI/Providers/OpenAiTrendResearchProvider.php — format recovery, coherent corroboration and provenance.
- app/Domain/Careers/Jobs/ResearchCareerTrend.php — decision-aware job context, distinct terminal evidence error.
- app/Domain/Careers/Services/CareerTrendResearch.php — bounded carryover, new-evidence gate and safe supplementation.
- app/Domain/Careers/Services/CareerTrendResearchQueue.php — decision-aware correction, live/stored routing and current source settings on admin retry.
- app/Domain/Careers/Services/CareerTrendSourceSelector.php — bounded, relevant, verified/feed evidence selection.
- app/Domain/Careers/Services/CareerTrendArticleTemplate.php — narrowly scoped single-primary-source guidance without changing the approved template.
- app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php and AiEditorialController.php — distinct retry eligibility, decision reason and source readiness.
- resources/js/components/admin/career-trends/{TrendDraftWorkspace,SourceReadiness}.tsx and resources/js/pages/admin/CareerTrendSettings.tsx — operational diagnostics and truthful source-mode guidance.
- tests/Feature/AI/CareerTrendResearchTest.php — new fake-provider integration cases: invalid JSON recovery and open-page provenance, new corroboration gate, verified stored fallback, uncertain one-source report recovery into private review.
- tests/Regression/{insightGenerationRecovery,insightsEditorialConfiguration}.test.mjs — updated and new static checks.

## Verification
Actual execution in the supplied workspace:
- git diff --check: passed.
- Focused Node regression suite: 14/14 passed.
- Broad Insights/Trends Node suite: original 98/128 passed, 30 failed; patched 101/131 passed, same 30 pre-existing failures, no newly failing test names.
- PHP, Composer and vendor/autoload.php are unavailable; local package installation was denied. PHP syntax and Laravel integration tests could not run.
- TypeScript check and Vite build attempted; blocked because tsc/vp dependencies are not installed. No production DB access, provider call, or live deployment was performed.
- Do not interpret the above as a live verification of successful generation.

## Apply locally (from the Laravel project root)
1. Back up/commit current work. Inspect the patch contents and unzip the changed files over the same base version. Do not overwrite .env, storage, vendor or node_modules.
2. Run on the local/isolated test environment only (RefreshDatabase must never target production):

    composer install
    npm ci
    php artisan optimize:clear
    php artisan test --filter=CareerTrendResearchTest
    node --test tests/Regression/insightGenerationRecovery.test.mjs tests/Regression/insightsEditorialConfiguration.test.mjs
    npm run types:check
    npm run build

3. Resolve any test/build blocker before promotion. Review and commit the changed files; use the established Git deployment.

## Deployment checklist
On production, after deploying the tested code and rebuilding assets with the project's existing release process:
- php artisan optimize:clear
- php artisan queue:restart
- sudo supervisorctl status
- php artisan schedule:list
- Confirm an active worker listens to ai-editorial (or the configured PM_AI_EDITORIAL_QUEUE), and queue retry_after is greater than the 110-second editorial job timeout. Recommended existing value: 180 seconds. Ensure Laravel scheduler executes every minute.
- If production uses Inertia SSR, rebuild SSR assets and restart the configured SSR service using the existing deployment procedure. Do not run database-reset commands.
- Check saved Insights source freshness/minimum, approved writer model, positive approved pricing/budgets, source policy and live web search capability. Do not reduce safeguards merely to produce a report.
- In Insights > Reports > Failed, open draft #2539, inspect the actual decision reason and use Retry with fresh evidence. Retry #2508/#2502 only while their attempts permit it; older reports can legitimately have stale source windows. Run one new test draft, inspect research and writer history until it reaches Ready for review, then review before publication. A valid content hold remains appropriate if suitable evidence genuinely does not exist.
- Never manually change request status or clear uncertain financial outcomes to force retries.

## Read-only runtime diagnostic (no secrets)
To inspect the cited drafts without decrypting any payload or mutating production data:

    php artisan tinker --execute='dump(DB::table("ai_editorial_drafts")->whereIn("id",[2539,2508,2502])->get(["id","status","request_id","trend_research_error","trend_research_attempts","trend_search_calls","trend_research_diagnostics","generation_attempts"])); dump(DB::table("ai_requests")->whereIn("subject_id",[2539,2508,2502])->where("feature_code","trend_draft")->whereIn("subject_type",["editorial_draft","trend_web_research"])->orderByDesc("id")->get(["id","subject_id","subject_type","status","model","provider","error_code","generation_diagnostics"]));'

Acceptance criteria: new eligible live or approved source evidence is collected; no repeated writer on unchanged evidence following an evidence decision; valid report reaches private review; no fabricated sources, bypassed moderation, duplicate paid request or silent public publication. No build or live deployment has been claimed.


## Follow-up: remove the suggested publisher count limit
The source setup screenshot showed a separate validation error: "Enter up to 16 valid publisher domains without URLs." The original evidence-recovery patch did not remove this restriction. The v2 cumulative patch removes the fixed count check in CareerTrendSettingsController; valid domain suggestions are still normalized and deduplicated. Existing 10,000-character text limit and domain-only format validation remain. Near that limit, newline separators keep the normalized value within the saved input boundary. Suggestions are not an allowlist and worldwide discovery remains unchanged. Search-call, daily budget, actual source count and evidence-quality safeguards are unchanged; a longer list does not trigger one request per domain.

Additional affected files:
- app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php
- resources/js/pages/admin/CareerTrendSettings.tsx (clarified source hint)
- tests/Feature/AI/CareerTrendSettingsTest.php (60 unique publishers, duplicate case handling, unrelated tab save, invalid URLs, input-size protection, near-limit resave and empty suggestions)
- tests/Regression/insightsConfigurationTextLimits.test.mjs (static removal regression).

Verification: focused Node regression suite passed 16/16; git diff --check passed. Laravel feature tests were added but could not be executed because PHP/Composer/vendor are absent. No database migration required. In the isolated local test environment run php artisan test --filter=CareerTrendSettingsTest alongside the previous recovery test, then rebuild and deploy as above. After deployment, paste the complete domain list, save, reload the settings, and confirm the complete list persists before testing report generation.
