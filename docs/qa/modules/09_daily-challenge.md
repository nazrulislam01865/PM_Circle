# 09. Daily Challenge — QA plan and acceptance map

**Tracker module:** Daily Challenge  
**Task IDs:** DC-001–DC-039 (39 total)  
**Tracker priority / phase:** P0 / Phase 1 pre-release for all 39 rows  
**Tracker owner:** Nazrul  
**Approval decision:** Aminul (DC-039 archive evaluation policy)  
**Plan status:** Prepared from the supplied repository archive; execution results remain `Not Run`.

> Preserve every tracker ID, owner, priority, phase and acceptance statement. This document expands the test procedure; it does not mark any row Pass. The tracker catalogue is the source of truth for acceptance wording. The earlier version of this module file contained several copied/misaligned acceptance lines and a stale UTC-midnight warning; use this updated plan instead.

## 1. Scope and expected user journey

The Daily Challenge workflow has two related but separate paths:

1. **Editorial lifecycle:** an authorized admin configures topic/difficulty/template settings, generates a draft, reviews/edits it, assigns a publication date, and publishes it. Published content is displayed on the correct Dhaka calendar date and remains readable in the archive.
2. **Member participation and optional AI assessment:** a member submits an answer. The answer is persisted independently of AI availability or quota. When automatic review is enabled, the server queues a review request through `AiGateway`; an approved rubric is used to validate the returned assessment, and private score/feedback is shown only to the permitted author.

The AI evaluation allowance is a server-side control. Hiding or disabling a UI element is not sufficient: a direct request must not bypass admission. Failed/cancelled evaluations should not consume the durable successful-response allowance; queued/running/unknown requests must reserve capacity until a terminal state is known.

## 2. Business rules to verify

- All business-day calculations for challenge display and member review allowance use `Asia/Dhaka`, not the machine/browser timezone.
- Challenge answer submission and AI evaluation are independent. A member who has exhausted the evaluation allowance can still submit a permitted answer; only the AI assessment is withheld.
- One top-level answer per member per challenge is currently enforced. Use a second published challenge when checking whether the member can participate after using the AI quota.
- The member's answer is private by default. AI score/feedback/error state must not leak to another member, guest, or anonymous discussion viewer.
- AI output must match the published rubric and total score must remain within 0–10. Malformed or out-of-range output must not be shown as a valid assessment.
- Duplicate queue delivery / retries must not create duplicate provider calls for one admitted request. A deliberately recovered terminal failure is a separate, audited recovery attempt.
- Provider outage or disabled review must not make a published challenge unreadable and must not discard a saved answer.
- **Open product rule:** confirm whether the one-per-Dhaka-day rule applies to every plan or only the Free audience. The current migration explicitly seeds the Free audience with one daily review; other plans may use the legacy configured value or an individual override.
- **Approval rule:** whether archived/closed Daily Challenges may still be evaluated must be confirmed by Aminul. The current subject resolver accepts both `published` and `closed` daily-slot scenarios; this is current implementation behavior, not approval evidence.

## 3. Relevant architecture and source map

### Member-facing routes

| Route name | Current route shape | Purpose |
|---|---|---|
| `scenarios.index` | `GET /daily-challenge` | Public/member challenge index and archive |
| `scenarios.show` | `GET /scenarios/{scenario:slug}` | Challenge detail and response form |
| `scenarios.draft` | `PUT /scenarios/{scenario}/response-draft` | Private answer draft save |
| `scenarios.responses` | `POST /scenarios/{scenario}/responses` | Persist a member answer; may enqueue review |

The member routes are mounted through the application route group. Derive their actual browser URLs from named routes and `App\Support\ApplicationPath`; when the launch gate is active, the application may be mounted below `/home`.

### Admin routes

| Route name | Current route shape | Purpose |
|---|---|---|
| `admin.ai.daily-challenge.workspace` | `GET /admin/ai/daily-challenge/workspace` | Admin workspace, draft queue, published list, settings and history |
| `admin.ai.daily-challenge.workspace.settings` | `PUT /admin/ai/daily-challenge/workspace/settings` | Save schedule/content/template/assessment/AI/review settings |
| `admin.ai.daily-challenge.workspace.create` | `POST /admin/ai/daily-challenge/workspace/drafts` | Create manual/test generation draft |
| `admin.ai.daily-challenge.workspace.edit` | `PUT /admin/ai/daily-challenge/workspace/drafts/{draft}` | Edit draft |
| `admin.ai.daily-challenge.workspace.retry` | `POST /admin/ai/daily-challenge/workspace/drafts/{draft}/retry` | Retry an eligible failed draft |
| `admin.ai.daily-challenge.workspace.release` | `POST /admin/ai/daily-challenge/workspace/drafts/{draft}/release` | Release/assign publication |
| `admin.ai.daily-challenge.workspace.approve` | `POST /admin/ai/daily-challenge/workspace/drafts/{draft}/approve` | Approve draft |

Admin access is guarded by `AiAdminAccess` and the `ai.manage_editorial` permission. Do not test with an ordinary member account and do not bypass these guards.

### AI request routes

| Route name | Purpose |
|---|---|
| `ai.requests.store` (`POST /ai/requests`) | Generic member AI endpoint. The request validator intentionally excludes `daily_challenge_review`; Daily Challenge review is submitted by the server-side review job. |
| `ai.requests.show` (`GET /ai/requests/{uuid}`) | Member-owned request status/result lookup. |

Use `php artisan route:list --name=daily-challenge` and `php artisan route:list --name=ai.requests` after safe preflight if a route name or mounted path needs live confirmation.

### Code locations

- Member: `app/Http/Controllers/Scenario/ScenarioController.php`
- Admin: `app/Http/Controllers/Admin/DailyChallenge/DailyChallengeController.php`
- Admin workspace: `app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php`
- Settings/rules: `app/Domain/DailyChallenge/Services/DailyChallengeSettings.php`, `WorkspaceRules.php`, `DailyChallengeGenerationBrief.php`, `GenerationTemplate.php`
- Member read model: `app/Domain/DailyChallenge/Services/GrowthChallengeRead.php`
- Review job: `app/Domain/DailyChallenge/Jobs/QueueDailyChallengeReview.php`
- AI admission: `app/Domain/AI/Services/AiGateway.php`, `AiMemberPeriodLimits.php`, `AiSubjectContext.php`
- AI execution/result validation: `app/Domain/AI/Services/AiExecutionService.php`, `AiFeatureCatalog.php`, `app/Domain/AI/Jobs/ExecuteAiRequest.php`
- Models: `app/Models/Scenario.php`, `ScenarioResponse.php`
- UI: `resources/js/pages/admin/DailyChallenge.tsx`, `resources/js/pages/scenarios/Index.tsx`, `resources/js/pages/scenarios/Show.tsx`, `resources/js/components/scenarios/GrowthChallengeResponse.tsx`
- Styles: `resources/css/pm-daily-challenge-admin.css`, `resources/css/pm-growth-challenge.css`

### Persistence map

| Table | Purpose | QA fields/relationship |
|---|---|---|
| `scenarios` | Published challenge | `daily_slot`, `status`, `published_at`, `expires_at`, content fields |
| `scenario_responses` | Member answer/discussion | `user_id`, `scenario_id`, `parent_id`, `body`, `ai_review_status`, `ai_score`, `ai_feedback` |
| `ai_requests` | Durable AI request/admission/receipt | `user_id`, `feature_code`, `client_key`, `subject_type`, `subject_id`, `status`, `created_at`, `result_encrypted`, `error_code` |
| `ai_member_period_limits` | Daily/weekly/monthly allowance policy, not a usage ledger | `audience`, `user_id`, `feature`, `period`, `responses`, `output_tokens` |
| `daily_challenge_settings` | Editorial/review workspace settings | `auto_review`, `max_reviews_per_user_daily`, schedule and workspace settings |
| `scenario_rubric_versions` | Versioned approved scoring rubric | `scenario_id`, `version`, `criteria_json`, `max_score`, approval fields |
| `scenario_ai_reviews` | Persisted validated assessment record | `response_id`, rubric version, revision and score data |

## 4. Quota design: source-backed expectations

The current code has a newer allowance mechanism that must be tested instead of relying on the old UTC-only note:

1. `AiMemberPeriodLimits::window('day')` creates a window from local `Asia/Dhaka` midnight to the next local midnight, then converts the two bounds to UTC for the DB query.
2. `AiGateway::admit()` checks the idempotency key, locks the member row inside a DB transaction, rechecks the idempotency key, applies `AiMemberPeriodLimits::admit()`, and inserts the accepted `ai_requests` row in that transaction. The queued/running request is therefore the reservation.
3. The 2026-12-24 migration creates `ai_member_period_limits` and seeds the Free-audience `daily_challenge_review` policy with `period=day`, `responses=1` when the legacy setting still had its default value of 10. Existing non-default legacy values are preserved.
4. `AiMemberPeriodLimits::admit()` counts accepted/in-flight requests and excludes `failed` and `cancelled`; completed requests count as used. `provider_status_unknown` remains reserved because the provider outcome is unresolved.
5. `AiRequestController`'s generic `StartAiRequestRequest` excludes `daily_challenge_review`, so the public generic AI request endpoint is not an authorized way to invoke this review feature. `QueueDailyChallengeReview` calls the gateway from the server after the answer is saved.
6. The queue job uses a stable per-response idempotency namespace. A duplicate delivery with an existing non-terminal request returns without creating another provider operation. An audited recovery after a terminal failure intentionally creates a new recovery key.

**Important limitation:** `ai_requests` records `user_id` and UTC `created_at`; the Dhaka calendar date is derived from the time-window query. There is no separate persisted `usage_date` column or daily-usage ledger in the inspected schema. DC-015 therefore passes only if the owner accepts derived Dhaka-date accounting as satisfying “User and Dhaka date are recorded.” If a separately persisted local date is mandatory, log a backend gap instead of assuming it exists.

**Concurrency caution:** The row-lock strategy is visible in code, but the default PHPUnit configuration uses SQLite `:memory:`. SQLite does not prove the production DB's row-lock serialization under truly concurrent requests. An integration test against the actual deployed DB engine or an approved staging concurrency test is required before DC-017/DC-027 can be Pass.

## 5. Test personas and data fixtures

Use only dedicated synthetic personas:

- `qa-admin`: active admin with `ai.manage_editorial` and required quota-management permissions.
- `qa-free-a`: verified/onboarded Free member who owns challenge responses and receives one Free daily review.
- `qa-free-b`: a second independent Free member used to prove per-member isolation.
- `qa-paid-sandbox`: optional non-live paid test persona used only after confirming intended paid-plan quota policy.
- `qa-guest`: unauthenticated browser.

Fixture requirements:

- One current published daily-slot challenge with a valid, published 10-point rubric.
- One past published/closed daily-slot challenge for archive checks and DC-039 (do not evaluate it until Aminul decides).
- One eligible failed draft and one normal draft for retry/edit checks.
- Distinct synthetic answer text; do not copy real member content.
- AI provider HTTP fakes or an approved provider sandbox. Never use production provider credentials for QA.

## 6. Automated test inventory and commands

Run only after confirming repository root, clean/understood Git status, supported PHP, and PHPUnit isolation. Inspect `composer.json`, `phpunit.xml` and shell environment first. The default PHPUnit config uses in-memory SQLite, array cache/session/mail and synchronous queue; it does not prove production DB concurrency.

Focused suites:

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

Relevant standalone source-contract checks (not included in PHPUnit's testsuite):

```bash
node --test tests/Regression/dailyChallengeTestSubmission.test.mjs
node --test tests/Regression/dailyChallengeAssessmentAndDiscussion.test.mjs
node --test tests/Regression/dailyChallengeReleaseSchedule.test.mjs
node --test tests/Regression/memberDailyChallengePresentation.test.mjs
node --test tests/Regression/dailyChallengeWorkspaceTemplate.test.mjs
node --test tests/Regression/dailyChallengeTemplateCompliance.test.mjs
node --test tests/Regression/dailyChallengeAutomaticGeneration.test.mjs
```

Run a single narrow test before any suite-wide command. If PHP/Node versions are unsupported or the database cannot be proven isolated, stop and record Blocked. Do not run migrations/seeders with an unverified non-PHPUnit DB.

## 7. Task-by-task QA matrix

The table below preserves the tracker wording for every task and adds a concrete proof target. Every result starts as `Not Run` until the command/browser/API result is reviewed.

| ID | Task title (exact tracker wording) | Type | Exact tracker acceptance check | Concrete verification / evidence target |
|---|---|---|---|
| DC-001 | Review challenge topic settings | Admin | Configured topics match approved scope | Inspect saved topic/keyword settings, active master-data values and `WorkspaceRules::topics()` output; submit invalid/empty values and confirm server validation. Evidence: settings before/after + DB assertion. |
| DC-002 | Review difficulty settings | Admin | Difficulty values are valid | Verify only Beginner/Intermediate/Advanced generation levels are used and configured percentages total 100; invalid totals are rejected. Evidence: settings validation test + saved settings. |
| DC-003 | Review scenario configuration | Admin | Generated scenario follows approved format | Verify required title/summary/situation/question/facts/tags/takeaway and approved 10-point rubric schema; reject invalid generated payload. Evidence: generation/template test + sanitized draft snapshot. |
| DC-004 | Test challenge generation preview | QA | Admin sees generated draft | Generate using test mode or provider fake; confirm one draft appears in the correct admin list with status and content. Evidence: browser screenshot + draft row/test assertion. |
| DC-005 | Test challenge editing | QA | Modified draft saves | Edit a valid draft, save, reload, and verify changed fields persist without changing unrelated fields. Evidence: before/after sanitized payload + focused test. |
| DC-006 | Test challenge publication | QA | Published challenge appears on selected date | Assign an eligible Dhaka date/time, publish in isolated test/staging, and verify the same `daily_slot` and member-facing calendar slot. Evidence: DB assertion + member screenshot. |
| DC-007 | Test challenge archive | QA | Archived item is available as approved | Open an approved past challenge in archive, verify status/date/content and direct detail URL; don't infer AI-evaluation eligibility from archive visibility. Evidence: archive screenshot + scenario state. |
| DC-008 | Test failed challenge generation retry | QA | Retry creates at most one valid draft | Force a retryable failure using a fake; retry once and repeat delivery; assert no duplicate active draft/provider request for the slot. Evidence: request/draft counts + fake call count. |
| DC-009 | Test today's challenge view | QA | Correct Dhaka-date challenge appears | Freeze time immediately before/after Dhaka midnight; confirm the current-day slot changes at local midnight, not UTC midnight/browser timezone. Evidence: frozen-clock test and browser date/slot. |
| DC-010 | Test challenge archive view | QA | Past approved challenges are displayed | Confirm archive shows past `published`/`closed` approved daily slots, sorted/grouped by expected Dhaka publication date; ensure drafts/failed rows are absent. Evidence: fixtures + archive screenshot. |
| DC-011 | Test challenge answer submission | QA | Answer is saved to correct challenge | Submit a synthetic response on a chosen challenge; assert response `scenario_id`, `user_id`, `parent_id=null` and body. Evidence: response row assertion. |
| DC-012 | Test empty answer validation | QA | Empty answer is rejected | Submit empty/whitespace and one-character bodies directly to the endpoint; confirm server-side validation rejects and no response row is created. Evidence: 422/validation assertion + DB missing. |
| DC-013 | Test answer submission loading state | QA | Submit action shows pending state | Browser: submit a valid answer on throttled test connection; assert submit button disabled/busy indication appears until completion and does not double-submit. Evidence: short screen recording or screenshots + DOM state. |
| DC-014 | Test mobile challenge layout | QA | Question and answer field fit phone | Test 390×844 and 360×800; inspect horizontal overflow, readable prompt, textarea, submit control, keyboard/scroll behavior. Evidence: full-page mobile screenshots. |
| DC-015 | Create daily evaluation usage record | Backend | User and Dhaka date are recorded | Assert an accepted `ai_requests` row stores `user_id`, `feature_code=daily_challenge_review`, subject response and UTC `created_at` inside the exact Dhaka window. Confirm whether derived local date satisfies the product requirement; otherwise raise gap for explicit date/ledger. Evidence: isolated DB query + frozen-clock assertion. |
| DC-016 | Enforce one successful evaluation per day | Backend | Second evaluation cannot start | Use Free member A, admit one review, then attempt a new response review on another eligible challenge within same Dhaka day; second admission must be denied without second provider call. Evidence: request count, safe error and fake call count. |
| DC-017 | Reserve daily quota atomically | Backend | Concurrent requests cannot exceed quota | Run simultaneous admissions for the same member on the production DB engine using independent connections; exactly one reservation succeeds. SQLite-only tests are insufficient evidence. Evidence: integration test output + final request count. |
| DC-018 | Release reservation on provider failure | Backend | Failed evaluation does not consume quota | Simulate provider/admission failure that transitions request to `failed`; assert answer remains saved, failed request excluded from count, and a new eligible evaluation may be admitted. `provider_status_unknown` is not the same as failed and must stay reserved. Evidence: status transitions + subsequent admission assertion. |
| DC-019 | Return stored result for duplicate retry | Backend | Retry makes no duplicate model call | Deliver same review job/request twice with same stable idempotency key; assert one logical AI request and one model call, with the same receipt/status returned. Evidence: DB count + provider fake count. |
| DC-020 | Reset eligibility at Dhaka midnight | Backend | Next calendar day permits evaluation | Freeze at Dhaka 23:59:59 and 00:00:00; one day's request blocks within that day but the next day's new window admits. Test both sides of UTC date boundary. Evidence: exact UTC/local timestamps + assertions. |
| DC-021 | Show available evaluation count | Frontend | Eligible member sees one evaluation available | Inspect page props and member screen for remaining/available count; verify eligible member sees `1` or clear availability state. Current source appears not to pass a count prop—see backend gap report. Evidence: Inertia props + screenshot. |
| DC-022 | Show evaluation limit reached message | Frontend | Used member sees clear daily limit text | After quota is consumed, reload and verify member sees clear “daily evaluation limit reached” copy and cannot be misled by a generic provider-failure message. Current source appears to show only generic review status—see gap report. Evidence: Inertia props + screenshot. |
| DC-023 | Display evaluation score | Frontend | Score is visible on correct answer | Complete a fake review and verify author sees exact score out of 10 on own answer; another member/guest cannot see it. Evidence: owner and non-owner browser/API assertions. |
| DC-024 | Display evaluation feedback | Frontend | Feedback is readable | Verify criterion feedback, strengths/gaps/next actions and disclaimer render legibly without HTML injection or leaking private feedback to others. Evidence: screenshot + privacy assertions. |
| DC-025 | Test first evaluation request | QA | One valid answer receives evaluation | With review enabled and fake provider, submit valid answer and assert one queued request becomes completed with score/feedback. Evidence: browser state + request/response rows. |
| DC-026 | Test second evaluation request | QA | Second successful evaluation is denied | Repeat on a second eligible challenge on same Dhaka day; confirm no second successful evaluation and show a clear limit state. Link result to DC-016/DC-022. |
| DC-027 | Test concurrent evaluation requests | QA | At most one successful call occurs | Concurrently submit/admit two independent responses for one member; assert at most one provider operation/reservation succeeds. Use production-engine integration/staging, not one browser tab alone. |
| DC-028 | Test duplicate request retry | QA | Stored result is returned | Repeat same request key or duplicate queue delivery after completion; assert the same request/result is returned and no new model call is sent. |
| DC-029 | Test failed evaluation retry | QA | Failure does not consume valid quota | Cause a terminal fake provider failure, retry under the supported recovery flow, and assert prior failed request remains in history while a new attempt can be admitted without double-running the original. Evidence includes audit record. |
| DC-030 | Test two separate user accounts | QA | Each user receives independent quota | Use qa-free-a and qa-free-b: consume A's allowance; verify B still has one available and can receive one review. Verify no cross-user result/row access. |
| DC-031 | Test next-day evaluation | QA | New Dhaka calendar day resets eligibility | Repeat DC-020 through the end-to-end `AiGateway` path, not only the standalone window helper; verify next local day permits the new request. |
| DC-032 | Test direct API quota bypass | QA | Server denies extra call | POST a synthetic generic `/ai/requests` payload with `feature=daily_challenge_review`; expect request validation denial and zero AI request/provider calls. Also confirm review can only be submitted through the permitted server-side answer/job path. |
| DC-033 | Test participation after quota used | QA | Answers remain possible under suggested policy | Exhaust review quota on challenge A, then submit a normal answer to a separate published challenge B; response persists although no AI evaluation is admitted. |
| DC-034 | Test evaluation rubric | QA | Sample answer follows approved criteria | Evaluate synthetic sample answers with varied quality; check rubric criteria are scenario-specific, pinned to published version and feedback is grounded in supplied answer evidence. Evidence: rubric fixture + validated JSON/result. |
| DC-035 | Test evaluation score bounds | QA | Score stays within 0–10 | Test 0, 10, negative, >10, and mismatched rubric totals; only integer scores whose criteria sum to the approved 10-point rubric are accepted. |
| DC-036 | Test invalid evaluation response | QA | Malformed output is not displayed | Return malformed JSON, missing fields, unknown criterion keys, unsupported values or rubric-version mismatch from fake provider; verify failed state and no invalid assessment UI/data. |
| DC-037 | Test evaluation timeout | QA | Failure is recoverable | Simulate timeout with no confirmed provider outcome; verify bounded timeout, safe failed/unknown state, answer retained, no blind duplicate retry, and documented recovery path. Evidence: job/request status + logs sanitized. |
| DC-038 | Test provider outage | QA | Published challenge remains readable | Disable/fake provider outage after challenge publication; verify index, detail, archive and saved responses remain readable and no generation/review request is triggered by GET. |
| DC-039 | Confirm archive evaluation eligibility | Approval | Aminul confirms whether past challenges qualify | Keep `Blocked` until Aminul records yes/no with date and policy. Current `AiSubjectContext` accepts `published` and `closed` daily-slot challenges. If approved no, create a separate implementation gap; if yes, add approval evidence and test. |

## 8. Recommended execution waves

1. **Read-only preflight and source discovery:** all tasks, no writes. Validate route names, flags, effective settings and current tests.
2. **Editorial workflow:** DC-001–DC-008. Use AI fakes/test mode and synthetic dates.
3. **Member reader and answer flow:** DC-009–DC-014, DC-023–DC-024, DC-033, DC-038. Browser testing on desktop and mobile viewport.
4. **Quota/backend controls:** DC-015–DC-020 and DC-025–DC-032, DC-034–DC-037. Tests first, then approved real-DB concurrency staging verification.
5. **Approval:** DC-039 only after Aminul's explicit decision.

Do not batch all 39 into one blind Claude Code run. Review each wave's evidence and defect list before continuing.

## 9. Evidence and result rules

For every task record:

- Task ID and exact tracker acceptance wording.
- Commit/branch and environment (`PHPUnit SQLite`, dedicated staging DB engine, or browser-only).
- Synthetic persona and fixture IDs only.
- Test command / route name / viewport / test timestamp, including Dhaka local time and UTC equivalent for boundary tests.
- Expected vs actual result, exit code and relevant assertion/provider-fake count.
- Sanitized screenshot, API assertion, DB assertion or log excerpt.
- Status: `Pass`, `Fail`, `Blocked`, `Deferred`, or `N/A approved`. `Not Run` remains until execution. N/A needs Aminul's written approval.

Never attach secrets, raw tokens, real members' content, production dumps or private responses. If a test needs real provider calls, production writes or non-synthetic data, stop and request explicit authorization.

## 10. Module exit criteria

- All 39 tracker rows have an evidence-backed result or a precise Blocked/Deferred reason.
- DC-021/DC-022 quota status UI gap is implemented and verified or explicitly disabled/accepted by Aminul; a generic provider failure message is not a substitute for a quota state.
- DC-017/DC-027 have proven same-member concurrent behavior on the target DB engine.
- The cap scope (Free-only vs all member plans) is documented and test fixtures match the approved rule.
- DC-039 has an explicit Aminul decision.
- Every unresolved P0 blocker has an owner and retest condition; Claude Code does not make the release decision.
