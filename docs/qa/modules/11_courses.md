# 11. Courses and learning

**Tracker module:** Courses  
**Task count:** 48 (P0: 4; P1: 44; P2: 0)  
**Tracker owner(s):** Nazrul  
**Execution phases:** 1. Pre-release: 4; 3. Staging / next: 44

## Business logic and expected system behavior

The repository has managed course records, lessons, assessment questions, practice attempts, lesson progress, resources, reviews and certificates. Access is split across course browsing, enrollment/progress and optional certificate/AI features; each is controlled by published membership module access and route middleware. Admin authoring/import workflows are separate from public learner access. The release plan requires removal of exactly three approved test courses, publishing only approved/tested non-AI courses, and showing a Coming Soon state if no course is ready. Personalized AI course generation is not available to Free users.

## QA scope and release boundary

Four P0 tasks are pre-release. Forty-four P1 tasks are staging/next feature work. Do not start course implementation or publish content as part of a QA-only check. The P0 catalog cleanup/gating must be completed before Free release.

## Code locations to inspect

- `app/Models/LearningCourse.php`
- `app/Models/LearningCourseQuestion.php`
- `app/Models/LearningCoursePracticeAttempt.php`
- `app/Http/Controllers/Learning/LearningController.php`
- `app/Http/Controllers/Learning/DemoCourseController.php`
- `app/Http/Controllers/Learning/CourseLearningController.php`
- `app/Http/Controllers/Learning/CoursePracticeController.php`
- `app/Http/Controllers/Admin/LearningCourseController.php`
- `app/Http/Controllers/Admin/LearningCourseContentController.php`
- `app/Http/Controllers/Admin/LearningCourseImportController.php`
- `app/Domain/Learning/Actions/RecordLearningProgress.php`
- `app/Domain/Learning/Queries/`
- `app/Domain/Billing/Queries/MemberFeatureAccess.php`
- `routes/application.php`

## Existing automated tests to inspect first

- `tests/Feature/Learning/CourseAuthoringImportTest.php`
- `tests/Feature/Learning/CourseDynamicManagementTest.php`
- `tests/Feature/Learning/CourseLearningWorkspaceTest.php`
- `tests/Feature/Learning/CourseLibraryDeletionAndDeferredAccessTest.php`
- `tests/Feature/Learning/CoursePracticeContentTest.php`
- `tests/Feature/AI/CourseStartingPointTest.php`

## Module-specific execution notes

Course cleanup is ID-based and approved-only. Test old deep links as well as catalog cards; an item hidden from the list but still publicly accessible by slug is not removed. For P1 learner workflows, check persistence and server-side ownership rather than just local progress UI.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### CRS-001 — Show clean course catalog empty state

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No test data is displayed

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** No test data is displayed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-002 — Hide personalized course generation

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member cannot start AI course generation

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Free member cannot start AI course generation

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-003 — Test direct personalized course API

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public generation request is denied

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Public generation request is denied

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-004 — Check old course links

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Removed course pages are not public

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Removed course pages are not public

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-005 — Review course listing prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Catalog requirements are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Catalog requirements are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-006 — Review course detail prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Course detail requirements are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Course detail requirements are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-007 — Review lesson reading prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Reading requirements are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Reading requirements are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-008 — Review assessment prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Quiz and result requirements are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Quiz and result requirements are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-009 — Define course draft state

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Unpublished course is not public

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unpublished course is not public

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-010 — Define lesson order

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Lesson order is persisted

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Lesson order is persisted

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-011 — Create enrollment endpoint

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Eligible Free member can enroll

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Eligible Free member can enroll

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-012 — Create lesson progress update

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Reading progress is saved

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Reading progress is saved

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-013 — Create assessment attempt

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt links to learner and quiz

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Attempt links to learner and quiz

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-014 — Calculate quiz score

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Score matches expected answers

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Score matches expected answers

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-015 — Save quiz result

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Result persists after refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Result persists after refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-016 — Define course completion rule

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Completion follows configured lesson/quiz rules

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Completion follows configured lesson/quiz rules

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-017 — Create course editor

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Admin can save course draft

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Admin can save course draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-018 — Create lesson editor

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Admin can save lesson content

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Admin can save lesson content

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-019 — Implement lesson reorder

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Saved lesson order is reflected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Saved lesson order is reflected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-020 — Create practice scenario editor

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Scenario is separate from reading text

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Scenario is separate from reading text

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-021 — Create assessment question editor

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Question saves with answer key

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Question saves with answer key

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-022 — Implement course preview

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Admin can preview draft

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Admin can preview draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-023 — Implement publish course

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved draft becomes public

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Approved draft becomes public

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-024 — Implement unpublish course

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Course no longer appears publicly

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Course no longer appears publicly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-025 — Validate bulk import field mapping

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Supported columns map to course fields

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Supported columns map to course fields

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-026 — Reject invalid bulk import row

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Error identifies row and reason

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Error identifies row and reason

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-027 — Implement course catalog screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved courses are listed

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Approved courses are listed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-028 — Implement course detail screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Selected course details display

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Selected course details display

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-029 — Implement enrollment action

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Eligible user can enroll

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Eligible user can enroll

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-030 — Implement lesson reading screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Reading content displays correctly

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Reading content displays correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-031 — Implement lesson navigation

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Next and previous lesson work

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Next and previous lesson work

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-032 — Implement practice scenario screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Scenario is distinct from reading material

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Scenario is distinct from reading material

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-033 — Implement sample answer view

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Sample answer is accessible as approved

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Sample answer is accessible as approved

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-034 — Implement quiz screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Learner can select and submit answers

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Learner can select and submit answers

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-035 — Implement quiz results screen

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Saved score is displayed

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Saved score is displayed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-036 — Implement course progress indicator

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Progress matches saved lesson completion

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Progress matches saved lesson completion

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-037 — Implement course completion state

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Completed course is identified

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Completed course is identified

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-038 — Test approved course enrollment

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Free member enrolls successfully

**QA procedure**
1. Collect the evidence required by the preceding QA tasks and identify the named decision owner.
2. Request explicit approval for the exact scope/IDs/action; do not treat a verbal assumption or a green test run as approval.
3. Record approver, decision, timestamp, scope, exceptions and evidence link in the tracker.
4. If no approval exists, keep the dependent task Blocked and do not proceed.

**Acceptance criteria:** Free member enrolls successfully

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-039 — Test resume lesson progress

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Saved position is restored

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Saved position is restored

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-040 — Test correct quiz answer

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Expected points are awarded

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Expected points are awarded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-041 — Test incorrect quiz answer

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Expected points are withheld

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Expected points are withheld

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-042 — Test quiz reattempt rule

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Reattempt follows configuration

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Reattempt follows configuration

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-043 — Test course completion

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Completion rule updates status

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Completion rule updates status

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-044 — Test long reading content

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Text, lists and tables remain readable

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Text, lists and tables remain readable

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-045 — Test lesson media

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Images or other approved media render

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Images or other approved media render

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-046 — Test lesson mobile layout

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Long reading fits phone width

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Long reading fits phone width

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-047 — Test course accessibility

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Reading and controls are keyboard-accessible

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Reading and controls are keyboard-accessible

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CRS-048 — Test unauthorized course progress request

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Private learner progress is denied

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Private learner progress is denied

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
