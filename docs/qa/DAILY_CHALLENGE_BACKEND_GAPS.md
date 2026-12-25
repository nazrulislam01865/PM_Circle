# Daily Challenge — backend and integration gap report

**Audit basis:** Static inspection of the uploaded repository archive, dated 2026-12-24/25.  
**Execution status:** No PHPUnit, browser, provider or staging test was executed while preparing this report.  
**Important:** These are source-backed gaps and verification requirements, not runtime Pass/Fail results.

## Summary

The archive already contains substantial Daily Challenge backend functionality: editorial settings and generation workspace, draft retry/review/publish flows, challenge slot/archive reads, saved member responses, asynchronous AI assessment, rubric validation, per-member period policies, idempotent AI requests and failure recovery.

The largest confirmed implementation gap against the supplied DC task list is the member-facing daily evaluation availability state. The member challenge page currently exposes only whether automatic review is generally enabled; it does not appear to expose the member's remaining daily allowance or a specific “limit reached” state. There are also important product-rule questions and target-database integration tests that must be addressed before quota tasks can be passed.

## Findings

### GAP-DC-01 — No visible per-member remaining evaluation count / quota state

**Linked tasks:** DC-021, DC-022, DC-026  
**Severity:** P0 acceptance gap  
**Confidence:** High (direct source inspection)

Evidence from the archive:

- `ScenarioController::show()` passes `reviewAvailable` as a boolean derived from `daily_challenge_settings.auto_review`.
- The same page passes the member's `ownAnswer`, `draft`, and `assessmentCriteria`, but no remaining quota, used count, limit, reset time or explicit eligibility state.
- `GrowthResponseForm` uses the boolean to choose between “Submit for AI feedback” and “Submit response”; it does not know whether the member's allowance has already been used.
- `GrowthAssessment` displays queued/failed/completed status and score/feedback, but the failed message is generic (“Evaluation is unavailable. Your response was saved.”), not a quota-specific limit message.

**Required decision/fix:** Add an authenticated, privacy-safe availability projection for the current member and Dhaka date (e.g. `remaining=1|0`, `limit=1`, `resets_at` and an explicit reason/state), pass it to the page/component, and render clear states for available, already used, in progress/unknown, and provider unavailable. Keep answer submission active even when review quota is exhausted. Do not trust a client-submitted count; the server must recompute and enforce it.

**Verification:** Browser check DC-021/DC-022, plus feature tests for eligible and used member props, refresh persistence, and privacy isolation. Do not count an enabled review toggle as proof of one available review.

### GAP-DC-02 — Need product confirmation of the quota scope across membership plans

**Linked tasks:** DC-016, DC-017, DC-021, DC-022, DC-025–DC-031  
**Severity:** P0 policy ambiguity  
**Confidence:** High

Evidence from the archive:

- `database/migrations/2026_12_24_000210_create_ai_member_period_limits.php` seeds `audience=free`, `feature=daily_challenge_review`, `period=day`, `responses=1` (unless a non-default legacy setting was present).
- `AiMemberPeriodLimits::admit()` checks member-specific policies and, for Free, the Free audience policy. A member-specific rule takes precedence for the matching feature.
- Where no explicit period policy applies, `AiGateway` falls back to `daily_challenge_settings.max_reviews_per_user_daily` for `daily_challenge_review`.
- The legacy setting is initialized with default 10 and the workspace setting accepts values 1–50.

This means the Free audience has an explicit one-per-day default, but other plans may use the legacy configurable daily count (and individual overrides can change behavior). The supplied acceptance wording says one evaluation per day per user but does not define whether this is universal or Free-only.

**Required decision:** Aminul/product owner must choose one policy:

1. One successful review per authenticated member per Dhaka day, all plans; or
2. One per day for Free, with separate approved policy values for paid plans and individual overrides.

Record the chosen policy and the exact allowed counts by plan. Then test Free, each relevant paid plan, and member-specific override precedence. Do not silently infer universal behavior from the Free seed row.

### GAP-DC-03 — Atomic quota concurrency is not proven by the default SQLite test suite

**Linked tasks:** DC-017, DC-027  
**Severity:** P0 verification gap  
**Confidence:** High

Evidence from the archive:

- `AiGateway::admit()` uses a DB transaction and locks the member's `users` row, rechecks idempotency under the lock, evaluates quota and inserts the `ai_requests` reservation in the same transaction.
- `AiMemberPeriodLimits::admit()` counts accepted/in-flight requests in the Dhaka window; failed/cancelled rows do not consume the successful allowance.
- Default `phpunit.xml` uses SQLite `:memory:`. SQLite does not provide the same row-level `SELECT ... FOR UPDATE` concurrency semantics as the production DB engine.
- The inspected `MemberPeriodAllowanceTest` checks window boundaries and period math but is not a two-connection simultaneous end-to-end admission race test.

**Required verification:** Add or run a concurrency integration test against the actual target DB engine (e.g. a dedicated PostgreSQL/MySQL integration DB matching deployment). Start two independent connections/processes at the same barrier for one member and assert exactly one successful reservation/provider dispatch. Do not run a load/DoS test; keep this to two controlled requests.

### GAP-DC-04 — Dhaka date is derived, not persisted as a separate daily usage date

**Linked tasks:** DC-015, DC-020, DC-031  
**Severity:** P0 acceptance interpretation / data-model gap if explicit field required  
**Confidence:** High

Evidence from the archive:

- `ai_requests` stores the member, feature, subject, UTC `created_at`, status and idempotency key.
- `AiMemberPeriodLimits::window('day')` derives the Asia/Dhaka local midnight-to-midnight interval and converts the bounds to UTC for filtering.
- `ai_member_period_limits` stores policy definitions, not per-user usage rows.
- No separate `usage_date` / `dhaka_date` column or daily-usage ledger was found in the inspected migration/model paths.

**Interpretation:** The backend can reliably determine which Dhaka day a request belongs to using its UTC timestamp and the computed date range. However, the phrase “User and Dhaka date are recorded” could mean a separately persisted local calendar date.

**Required decision:** Confirm whether derived accounting is enough. If yes, DC-015 should assert `user_id`, feature, subject and timestamp fall within the expected Dhaka window. If a date snapshot must be persisted for audit/history, create an explicit data-model requirement and migration through a separately authorized implementation task.

### GAP-DC-05 — Archived/closed challenge evaluation is currently allowed, pending approval

**Linked task:** DC-039  
**Severity:** P0 approval blocker  
**Confidence:** High

Evidence from `app/Domain/AI/Services/AiSubjectContext.php`:

- For `daily_challenge_review`, subject resolution requires a non-null `daily_slot` and permits scenario statuses `published` and `closed`.
- The record must belong to the requesting member, be a top-level response, not be soft-deleted, and have an approved rubric.

**Required decision:** DC-039 remains Blocked until Aminul confirms whether old/closed daily-slot challenges can still receive an evaluation. If approved yes, add the written approval and test it. If approved no, implement a server-side restriction and regression test; do not rely on the UI to hide the option.

### GAP-DC-06 — Direct API bypass denial needs an explicit route-level regression test

**Linked task:** DC-032  
**Severity:** P0 test-coverage gap  
**Confidence:** High

Evidence from the archive:

- `StartAiRequestRequest` excludes `daily_challenge_review` from its `feature` allowlist.
- `AiRequestController::store()` passes only validated inputs into `AiGateway`.
- Daily Challenge review is submitted by `QueueDailyChallengeReview` after answer persistence.

**Required verification:** POST a well-formed synthetic payload with `feature=daily_challenge_review` to the named `ai.requests.store` endpoint. Assert a validation response (expected 422), no `ai_requests` row, no provider fake call, and no leakage of internal error detail. The route is authenticated/member-only; guest and admin/member permissions should also be asserted as applicable.

### GAP-DC-07 — End-to-end quota tests are incomplete relative to the task list

**Linked tasks:** DC-015–DC-020, DC-025–DC-032  
**Severity:** P0 test-coverage gap  
**Confidence:** High based on inspected tests

Existing coverage includes:

- `MemberPeriodAllowanceTest` exercises the Dhaka-window calculation, failed/unknown rows, period policies and individual-over-global precedence.
- `DailyChallengeRecoveryTest` exercises queue admission failure while preserving the member's answer, rubric validation, a real zero score, and audited retry after terminal failure.
- `QueueDailyChallengeReview` uses a stable idempotency key and refuses to re-admit while a non-terminal prior request exists.

The inspected test set does not establish all end-to-end task claims. Add dedicated tests for: one complete review per Free member/day, the second review on a different challenge, same-member concurrent admissions on the target DB engine, duplicate delivery result/call count, next-day end-to-end admission, and two different members with isolated allowances. A helper-only time-window test is not sufficient evidence for DC-020/DC-031.

### GAP-DC-08 — No browser E2E runner is declared in package dependencies

**Linked tasks:** DC-004–DC-014, DC-021–DC-024 and browser portions of DC-025–DC-038  
**Severity:** P1 test-infrastructure gap (manual verification still possible)  
**Confidence:** High for the supplied package manifest

Evidence:

- `package.json` declares the Vite+ check/build/type scripts and React app dependencies.
- The inspected manifest does not declare Playwright, Cypress or Puppeteer, and no browser E2E config was found in the archive.
- `tests/Regression/*.test.mjs` tests source-contract assumptions with `node:test`; it is not a real browser automation suite.

**Required action:** Use the attached `docs/qa/browser-checks/daily-challenge-browser-check.md` for controlled manual browser checks now. If repeatable E2E automation is required, raise a separate scope item to select/install an approved browser runner; do not claim the existing source-contract regression tests prove responsive/mobile behavior.

## Confirmed existing backend behavior (not a Pass result)

| Area | Source-backed implementation observed | Still needs test evidence |
|---|---|---|
| Answer persistence | `ScenarioController::respond()` validates and saves top-level answer in a transaction; answer creation is independent of AI review admission. | End-to-end browser persistence and quota-exhausted participation. |
| AI job | `QueueDailyChallengeReview` dispatches after save, checks answer ownership/status and handles `AiFailure` without deleting the answer. | Provider outage/timeout behavior under real queue settings. |
| Dhaka window | `AiMemberPeriodLimits::window()` uses `Asia/Dhaka` local midnight and UTC DB bounds. | Full admission on both sides of midnight. |
| Admission lock | `AiGateway` locks user row, rechecks idempotency, checks policy and inserts request in one transaction. | True concurrent race on target DB engine. |
| Failure quota | Failed/cancelled requests are excluded from period response count; unknown status reserves. | Provider failure, retry and ambiguous-timeout integration tests. |
| Direct endpoint | `StartAiRequestRequest` excludes `daily_challenge_review`. | Explicit 422/zero-provider-call regression test. |
| Rubric/output | AI feature catalog validates structured rubric output and 10-point total; existing tests cover scoring and invalid review output. | Full sample range (0/10/negative/>10) and display/privacy in browser. |
| Archive review | `AiSubjectContext` accepts `published` and `closed` daily-slot scenarios. | Aminul approval before DC-039 can pass. |

## Recommended backend fix/test backlog

1. Add member-specific remaining-quota state to the challenge detail page and a quota-specific message; preserve answer posting when exhausted.
2. Record the approved quota scope across Free/paid plans and align global settings, Free defaults and per-member overrides.
3. Add end-to-end feature tests for first/second admission, failed release, duplicate retry, separate members, direct endpoint denial and next Dhaka day.
4. Add a controlled two-connection concurrency integration test against the deployment DB engine.
5. Confirm whether a separate persisted Dhaka `usage_date` is required.
6. Obtain Aminul's explicit decision for archived/closed challenge evaluation and enforce the selected rule server-side.

No application code was changed and no tests/provider requests were executed while preparing this gap report.
