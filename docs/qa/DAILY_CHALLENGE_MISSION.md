# PMwaypoint Daily Challenge QA mission (DC-001–DC-039)

Moved from the root `CLAUDE.md`. Use it together with `AGENTS.md` when working on this assignment. The 462-task catalogue is `07_FULL_TASK_CATALOG.md`; this pass is limited to DC-001–DC-039. Sections 1–12 below are unchanged (where section 12 says to read `CLAUDE.md`, also read this file); the old section 13 (build and architecture) now lives in `CLAUDE.md`.

> As of 2026-12-26, `docs/qa/02_BUSINESS_LOGIC_AND_RELEASE_RULES.md`, `03_TEST_ENVIRONMENT_AND_DATA_SAFETY.md` and `06_RISK_REGISTER_AND_OPEN_DECISIONS.md`, listed below, are not in the checkout. They exist in git history at `6424e069^`. If they are still missing, report that and do not guess their contents.

## 1. Current mission

Perform evidence-based QA and gap discovery for **Daily Challenge tasks DC-001 through DC-039** using these documents:

- `docs/qa/modules/09_daily-challenge.md` — task-by-task QA plan and source map.
- `docs/qa/browser-checks/daily-challenge-browser-check.md` — manual browser checklist.
- `docs/qa/DAILY_CHALLENGE_BACKEND_GAPS.md` — source-backed gaps and verification requirements.
- `docs/qa/06_RISK_REGISTER_AND_OPEN_DECISIONS.md` — project-wide open decisions.
- `docs/qa/07_FULL_TASK_CATALOG.md` — exact tracker IDs, owners, priorities, phases and acceptance text.

Default mode is **QA-only: inspect, test, verify, capture evidence and report**. Do not implement features, refactor code, migrate schemas, change live settings, delete data, call real AI providers, deploy or decide release readiness unless the user separately authorizes that exact action. If a feature is absent, report the gap and the owning task; do not silently implement it during QA.

## 2. Read before work

Read in this order:

1. `AGENTS.md`
2. `docs/qa/README.md`
3. `docs/qa/03_TEST_ENVIRONMENT_AND_DATA_SAFETY.md`
4. `docs/qa/02_BUSINESS_LOGIC_AND_RELEASE_RULES.md`
5. `docs/qa/modules/09_daily-challenge.md`
6. `docs/qa/browser-checks/daily-challenge-browser-check.md`
7. `docs/qa/DAILY_CHALLENGE_BACKEND_GAPS.md`
8. `docs/qa/06_RISK_REGISTER_AND_OPEN_DECISIONS.md`
9. The relevant live routes, middleware, controllers, services, models, migrations and tests.

The task catalogue is authoritative for exact acceptance wording. If a task/module document conflicts with the catalogue or live code, record the discrepancy; do not quietly rewrite acceptance to match implementation.

## 3. Verified project map from the supplied archive

- Backend: Laravel 13, PHP `^8.3`.
- Frontend: Inertia Laravel v3, React 19, TypeScript, Tailwind v4 and Vite+.
- Member routes: `routes/application.php`, controller `app/Http/Controllers/Scenario/ScenarioController.php`, pages `resources/js/pages/scenarios/Index.tsx` and `Show.tsx`.
- Member response component: `resources/js/components/scenarios/GrowthChallengeResponse.tsx`.
- Admin UI/controller: `resources/js/pages/admin/DailyChallenge.tsx`, `app/Http/Controllers/Admin/DailyChallenge/DailyChallengeController.php`, `WorkspaceController.php`.
- Domain services/jobs: `app/Domain/DailyChallenge/` and `app/Domain/AI/`.
- Main persistence: `scenarios`, `scenario_responses`, `ai_requests`, `ai_member_period_limits`, `daily_challenge_settings`, `scenario_rubric_versions`, `scenario_ai_reviews`.
- Access: member challenge routes use `EnforceModuleAccess:daily`; admin workspace authorizes `ai.manage_editorial` through `AiAdminAccess`.
- Route mounting may be under `/home` when `COMING_SOON_ENABLED=true`; use named routes and `App\Support\ApplicationPath`, not guessed paths.
- Generated Wayfinder files under `resources/js/actions`, `resources/js/routes`, `resources/js/wayfinder` and generated UI primitives must not be edited by hand.

## 4. Current Daily Challenge flow

### Editorial

Admin configures topic/keyword scope, difficulty weights, content template, fixed assessment rubric, publication schedule and review settings. Workspace generation creates editorial drafts; admin can inspect/edit/approve/assign/retry/release them. Publication creates the `Scenario` with a `daily_slot` and publication state. Public/member read models use Dhaka dates for challenge display and archive grouping.

Key source files:

- `app/Domain/DailyChallenge/Services/WorkspaceRules.php`
- `app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php`
- `app/Domain/DailyChallenge/Services/GenerationTemplate.php`
- `app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php`
- `app/Http/Controllers/Admin/DailyChallenge/DailyChallengeController.php`

### Member answer and evaluation

`ScenarioController::respond()` validates and persists the member answer independently of AI assessment. When auto-review applies, the server dispatches `QueueDailyChallengeReview`; the job calls `AiGateway`, which performs transactional admission and creates an `ai_requests` reservation before queued execution. Assessment output is checked against a published rubric before score/feedback is persisted. Assessment fields are private and only exposed to the eligible author.

Key source files:

- `app/Http/Controllers/Scenario/ScenarioController.php`
- `app/Domain/DailyChallenge/Jobs/QueueDailyChallengeReview.php`
- `app/Domain/AI/Services/AiGateway.php`
- `app/Domain/AI/Services/AiMemberPeriodLimits.php`
- `app/Domain/AI/Services/AiSubjectContext.php`
- `app/Domain/AI/Services/AiExecutionService.php`
- `app/Domain/AI/Services/AiFeatureCatalog.php`

## 5. Quota and time-window rules — use current code, not stale notes

The archive includes migration `database/migrations/2026_12_24_000210_create_ai_member_period_limits.php`, which adds the explicit period policy table and a Free-audience one-per-day review policy unless a non-default legacy cap existed.

- `AiMemberPeriodLimits::window('day')` uses `Asia/Dhaka` calendar midnight-to-midnight, then converts start/end to UTC DB bounds.
- `AiGateway::admit()` locks the member row inside a transaction, rechecks idempotency under the lock, evaluates allowance and inserts the `ai_requests` reservation in the same transaction.
- Queued/running/unknown provider state remains reserved; failed/cancelled requests do not count toward the successful response count.
- `ai_requests` persists `user_id`, feature, subject and UTC `created_at`; local Dhaka date is derived from the bounded query. No dedicated `usage_date` column/usage ledger was found. Confirm whether that satisfies DC-015.
- The explicit one-review/day policy in the migration targets the Free audience. Other plans may use `daily_challenge_settings.max_reviews_per_user_daily` or explicit individual policies. DC-016 etc. cannot be passed until the intended plan scope is confirmed.
- `AiSubjectContext` currently allows both `published` and `closed` daily-slot challenges. DC-039 stays Blocked pending Aminul's explicit decision.
- The generic `POST /ai/requests` validator excludes `daily_challenge_review`; the Daily Challenge review job is the authorized server-side submission path.
- SQLite in the default PHPUnit config is not sufficient to prove production row-lock concurrency. DC-017/DC-027 require a controlled two-connection test against the deployed DB engine.

Do not repeat the old note that current code uses a UTC midnight window for the Daily Challenge quota. The current `AiMemberPeriodLimits` implementation uses Dhaka-day windows. Verify the runtime behavior with tests before changing any risk status.

## 6. Known source-backed implementation gaps to verify first

Read `docs/qa/DAILY_CHALLENGE_BACKEND_GAPS.md` before testing. The main observations from static review are:

1. `ScenarioController::show()` appears to pass only a boolean `reviewAvailable`, not the member's remaining quota/count. `GrowthResponseForm` cannot display an accurate available-count or quota-reached state. Linked tasks: DC-021/DC-022.
2. One-per-day scope is explicit for Free; paid-plan default behavior may follow the configurable legacy cap. Product confirmation is needed if the task means all authenticated plans.
3. The lock-based admission design exists, but same-member concurrency is not proven by SQLite-only unit tests.
4. Dhaka date is derived from UTC timestamps/window bounds; no separately persisted local usage date was found.
5. Closed/archived daily slots are accepted by the AI subject resolver; Aminul must decide whether this is intended.
6. No Playwright/Cypress/Puppeteer dependency or browser E2E configuration was found in the supplied package manifest. Use the manual browser checklist; do not call source-contract `node:test` checks browser tests.

These are not runtime test outcomes. Confirm current source and tests again before filing or closing a defect.

## 7. Test personas and data safety

Use only synthetic staging/test personas:

- `qa-admin`: authorized `ai.manage_editorial` test admin.
- `qa-free-a`: verified, onboarded Free member.
- `qa-free-b`: second verified Free member for quota isolation/ownership checks.
- `qa-paid-sandbox`: optional paid-plan sandbox persona after quota scope is approved.
- `qa-guest`: logged-out visitor.

Use synthetic challenge records and answer strings, published test rubrics, and fake AI transport. Verify no production DB, production queue, live provider key, real user or real answer is involved. Do not print `.env`, credentials, cookies, CSRF/session values, raw tokens, private member content or production DB rows. Stop if the environment is unclear.

## 8. Safe command and test order

Before any test/build/Artisan command:

1. Run `git status --short` and inspect diffs. Preserve unrelated work.
2. Verify repository root and PHP/Node/package manager versions.
3. Inspect `composer.json`, `package.json`, `phpunit.xml`, exported `DB_*` variables and cached config behavior without exposing secrets.
4. Confirm PHPUnit uses the intended isolated database. Remember: PHPUnit's in-memory SQLite does not guarantee that arbitrary Artisan commands use SQLite.
5. Neutralize provider credentials using the project-approved test wrapper. Never call a real AI provider.

Focused PHPUnit commands:

```bash
php artisan test tests/Feature/AI/DailyChallengeAiTest.php
php artisan test tests/Feature/AI/DailyChallengeRecoveryTest.php
php artisan test tests/Feature/AI/DailyChallengeWorkspaceSettingsTest.php
php artisan test tests/Feature/AI/DailyChallengeReleaseScheduleTest.php
php artisan test tests/Feature/AI/DailyChallengeGenerationGuidanceTest.php
php artisan test tests/Feature/AI/DailyChallengeModerationProviderTest.php
php artisan test tests/Feature/Admin/DailyChallengeFullPageReviewTest.php
php artisan test tests/Feature/Admin/DailyChallengePublicContentTest.php
php artisan test tests/Feature/Community/GrowthChallengePrivacyTest.php
php artisan test tests/Feature/Community/ScenarioDiscussionReplyTest.php
php artisan test tests/Feature/AI/MemberPeriodAllowanceTest.php
```

Run individual focused tests/filters first. The project documents a safe provider-neutral test pattern; adapt only the `artisan test` target and retain the no-provider environment:

```bash
PM_MAIL_PROVIDER=laravel E2A_API_KEY= OPENAI_API_KEY= OPENAI_DAILY_CHALLENGE_API_KEY= OPENAI_EDITORIAL_IMAGE_API_KEY= OPENAI_RESUME_EXTRACT_API_KEY= GEMINI_API_KEY= RECAPTCHA_SECRET_KEY= PM_AI_ENABLED=false \
  php artisan test tests/Feature/AI/DailyChallengeRecoveryTest.php --filter='test_name'
```

Relevant standalone `node:test` source-contract checks (not browser tests; outside PHPUnit):

```bash
node --test tests/Regression/dailyChallengeTestSubmission.test.mjs
node --test tests/Regression/dailyChallengeAssessmentAndDiscussion.test.mjs
node --test tests/Regression/dailyChallengeReleaseSchedule.test.mjs
node --test tests/Regression/memberDailyChallengePresentation.test.mjs
node --test tests/Regression/dailyChallengeWorkspaceTemplate.test.mjs
node --test tests/Regression/dailyChallengeTemplateCompliance.test.mjs
node --test tests/Regression/dailyChallengeAutomaticGeneration.test.mjs
```

For frontend changes run relevant `npm run check` and `npm run types:check`; run `npm run build` after broader changes. Use PHP 8.3+ and Node version supported by `package.json`/lock/toolchain. Do not assume the machine-specific PHP binary path in an archived document is valid on another machine.

## 9. Execution sequence

1. **Preflight/discovery:** read-only. Map DC-001–DC-039 to exact routes/components/services/tables/tests. Report gaps; no code/data changes.
2. **Editorial workflow:** DC-001–DC-008 with fake generation and synthetic challenge dates.
3. **Member page and answer flow:** DC-009–DC-014, DC-023–DC-024, DC-033 and DC-038. Follow the manual browser checklist at desktop and phone viewports.
4. **Quota and AI safety:** DC-015–DC-020 and DC-025–DC-032, DC-034–DC-037. Use fakes; use target-DB integration test for concurrency.
5. **Approval:** DC-039 only after Aminul's decision is recorded.
6. **Report:** update evidence and a task-by-task result table. Keep unexecuted rows `Not Run`; do not count Blocked/Deferred/N/A as Pass.

Do not ask Claude Code to “finish all tasks” in one unreviewed run. Execute one coherent wave, review evidence/defects, then authorize the next wave.

## 10. Required task report format

For every task, include exact tracker ID and acceptance text, implementation status from source inspection, test command/route/browser viewport, persona and synthetic fixture IDs, expected vs actual result, command exit code/assertion, provider fake call count where relevant, evidence path, final status and defect ID. Distinguish:

- **Implemented, not tested**
- **Tested and passed**
- **Failed**
- **Missing/not implemented**
- **Blocked by environment or approval**
- **Deferred by scope**

Never report a Pass from code inspection alone. For a defect, show a minimal synthetic reproduction, exact source/test location, impact, severity, smallest safe fix and retest condition. Do not implement a fix until authorized.

## 11. Release and approval boundary

All DC rows are P0 Phase 1 in the supplied tracker. Any unresolved P0 blocker must be documented for Aminul. Claude Code does not approve archived challenge evaluation, quota policy, release exceptions, production changes or go/no-go. Do not deploy. Production browser checks require explicit separate approval after the normal release gate.


## 12. First Claude Code prompt for this handoff

Start with a read-only discovery run. Paste the prompt below into Claude Code after these files are placed at the repository root:

```text
Read AGENTS.md and CLAUDE.md first. Then read docs/qa/modules/09_daily-challenge.md, docs/qa/browser-checks/daily-challenge-browser-check.md, docs/qa/DAILY_CHALLENGE_BACKEND_GAPS.md, docs/qa/03_TEST_ENVIRONMENT_AND_DATA_SAFETY.md and the exact DC-001–DC-039 tracker rows.

Do not modify application code, settings, migrations, data, tracker statuses or deployment. Do not call a real AI provider.

Perform a read-only Daily Challenge preflight:
1. Record git status, branch and commit; preserve uncommitted changes.
2. Verify PHP/Node versions and inspect composer.json, package.json and phpunit.xml. Confirm test DB isolation and provider neutralization without printing secrets.
3. Map DC-001–DC-039 to the actual routes, middleware, controllers, React pages/components, services, models, migrations and existing tests.
4. For each task, report Implemented / Partially implemented / Missing / Cannot verify from archive, with exact source and test references. Do not mark Pass.
5. Specifically verify the remaining-quota UI for DC-021/DC-022, plan scope of the one-per-Dhaka-day cap, explicit/derived Dhaka usage date for DC-015, target-DB atomic concurrency for DC-017/DC-027, direct endpoint rejection for DC-032, and Aminul's approval requirement for DC-039.
6. Identify focused test commands for each task and distinguish PHPUnit/unit tests from manual browser checks and target-DB integration checks.
7. Produce a sanitized discovery report with a task-by-task gap list, evidence paths, environment blockers and recommended implementation tickets.

Stop after reporting. Do not fix anything or change any task status.
```

After the preflight is reviewed, authorize one wave at a time using the run sequence in section 9.

