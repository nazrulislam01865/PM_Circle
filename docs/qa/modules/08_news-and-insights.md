# 08. News and Insights (Newsroom)

**Tracker module:** News and Insights  
**Task count:** 27 (P0: 27; P1: 0; P2: 0)  
**Tracker owner(s):** Pritha  
**Execution phases:** 1. Pre-release: 27

## Business logic and expected system behavior

The release surface is Newsroom. The project has separate newsletter and Trends/Insights subsystems; do not merge their tables, pipelines or admin studio. `INSIGHTS_ENABLED` defaults false in the archived config, and `ApplicationPath` maps retired Insights links to Newsroom when that flag is off. The release plan permits controlled editorial AI content generation but does not permit public member generation. Public articles must be read-only for visitors unless a specific approved interaction is enabled.

## QA scope and release boundary

All 27 tracker tasks are P0 pre-release. Verify public Newsroom reading and approved article interactions, while separately verifying the retired `/insights` behavior and that public user-triggered generation is unavailable.

## Code locations to inspect

- `app/Http/Controllers/PublicSite/NewsletterController.php`
- `app/Http/Controllers/PublicSite/NewsroomInteractionController.php`
- `app/Http/Controllers/PublicSite/InsightInteractionController.php`
- `app/Http/Controllers/Admin/NewsletterController.php`
- `app/Domain/Newsletter/Services/`
- `app/Domain/Careers/Services/`
- `app/Domain/Careers/Jobs/`
- `app/Support/Home/GrowthPublicContent.php`
- `app/Support/ApplicationPath.php`
- `config/insights.php`
- `routes/application.php`

## Existing automated tests to inspect first

- `tests/Feature/Admin/NewsletterTest.php`
- `tests/Feature/Trends/InsightsRetiredTest.php`
- `tests/Feature/Trends/InsightEngagementTest.php`
- `tests/Feature/Trends/InsightReportReviewTest.php`
- `tests/Regression/InsightUnifiedArticleCheck.php`
- `tests/Regression/InsightCurrentTemplateCheck.php`

## Module-specific execution notes

Do not treat a redirect from `/insights` to `/newsroom` as a missing Newsroom feature. Do not reactivate the retired module merely to make an old URL work. Public pages, newsletter content, Trends/Insights reports and admin Newsletter Studio are separate scopes.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### NEWS-001 — Review configured news topics

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Topics match approved editorial scope

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Topics match approved editorial scope

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-002 — Review tone configuration

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Tone matches approved setting

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Tone matches approved setting

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-003 — Review source configuration

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Credible approved sources are configured

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Credible approved sources are configured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-004 — Review excluded topics

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Excluded categories are blocked

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Excluded categories are blocked

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-005 — Review publication schedule

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Schedule uses Asia/Dhaka timezone

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Schedule uses Asia/Dhaka timezone

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-006 — Test article generation preview

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Generated draft is visible to admin

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Generated draft is visible to admin

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-007 — Test article editing

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Edited article saves as draft

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Edited article saves as draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-008 — Test article publication

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Approved article appears publicly

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Approved article appears publicly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-009 — Test article unpublication

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Unpublished article stops appearing

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unpublished article stops appearing

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-010 — Test failed generation retry

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Retry creates a valid draft or safe error

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Retry creates a valid draft or safe error

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-011 — Validate required article output fields

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Malformed article cannot publish

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Malformed article cannot publish

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-012 — Validate source URL

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid source reference is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Invalid source reference is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-013 — Validate publication date

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Article date is stored correctly

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Article date is stored correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-014 — Check article deduplication

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Repeated article is not duplicated

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Repeated article is not duplicated

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-015 — Check publication state filtering

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Draft articles cannot be fetched publicly

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Draft articles cannot be fetched publicly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-016 — Check generation job logging

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Job outcome and usage are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Job outcome and usage are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-017 — Test generated article source link

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Link opens its referenced source

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Link opens its referenced source

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-018 — Test news list

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Published article appears in list

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Published article appears in list

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-019 — Test article detail

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Correct content opens

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Correct content opens

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-020 — Test category filter if available

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Results match selected category

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Results match selected category

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-021 — Test search if available

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Results match query

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Results match query

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-022 — Test article share link

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Share URL opens correct article

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Share URL opens correct article

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-023 — Test article mobile layout

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Article is readable on phone

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Article is readable on phone

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-024 — Test news empty state

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Empty list has clear copy

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Empty list has clear copy

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-025 — Test news API error state

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Failure shows useful message

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Failure shows useful message

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-026 — Test provider outage with existing article

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Published articles remain readable

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Published articles remain readable

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### NEWS-027 — Test direct public article generation

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public user cannot invoke generation

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Public user cannot invoke generation

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
