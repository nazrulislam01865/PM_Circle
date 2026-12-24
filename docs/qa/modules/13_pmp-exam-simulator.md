# 13. PMP Exam Simulator

**Tracker module:** PMP Exam Simulator  
**Task count:** 27 (P0: 2; P1: 0; P2: 25)  
**Tracker owner(s):** Nazrul  
**Execution phases:** 1. Pre-release: 2; 5. PMP last: 25

## Business logic and expected system behavior

The PMP simulator has its own public pages, admin question-bank management, exam attempts, learner answer state, result/analytics and optional AI question explanations/follow-ups. Membership policy and route gates control exam browse/practice/review and AI eligibility. The release plan says keep public access disabled and complete PMP development last, after other modules and payment/plan work. This means the P0 launch checks are intentionally negative-access checks, not proof that the full simulator is ready for members.

## QA scope and release boundary

Two P0 checks are pre-release: hide the simulator and deny direct Free-member access. The remaining 25 P2 tasks are explicitly deferred to the last PMP stage; do not start them as part of the Free launch.

## Code locations to inspect

- `app/Http/Controllers/Exam/PmpExamController.php`
- `app/Http/Controllers/Exam/PmpAiUsageController.php`
- `app/Http/Controllers/Exam/PmpQuestionChatController.php`
- `app/Services/Exam/PmpQuestionPool.php`
- `app/Domain/AI/Services/AiPmpTokenQuotaService.php`
- `app/Support/Exam/PmpPublicContent.php`
- `app/Domain/Billing/Queries/MemberFeatureAccess.php`
- `config/pm-pmp.php`
- `config/module-access.json`
- `routes/application.php`

## Existing automated tests to inspect first

- `tests/Feature/Exam/PmpExamStartSelectionTest.php`
- `tests/Feature/Exam/PmpPersonalDashboardTest.php`
- `tests/Feature/Exam/PmpDashboardSummaryTest.php`
- `tests/Feature/Exam/PmpExamAdminManagementTest.php`
- `tests/Regression/PmpPublicMultiSampleStaticCheck.php`
- `tests/Regression/PmpPersonalDashboardContractCheck.php`

## Module-specific execution notes

Test both navigation visibility and direct route/API authorization as a Free member. A hidden navigation item alone is not sufficient. The P2 simulator workflows must remain Deferred until the release plan owner authorizes the PMP phase.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### PMP-001 — Hide PMP Exam Simulator from public navigation

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free users cannot start exam

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Free users cannot start exam

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-002 — Test direct PMP exam route

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member is denied protected access

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member is denied protected access

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-003 — Confirm exam format

- **Work type:** Refinement  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved simulation format is documented

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Approved simulation format is documented

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-004 — Confirm question count

- **Work type:** Refinement  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved count is configured

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Approved count is configured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-005 — Confirm timer duration

- **Work type:** Refinement  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved duration is configured

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Approved duration is configured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-006 — Create question bank import

- **Work type:** Admin  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Validated question rows import correctly

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Validated question rows import correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-007 — Validate question answer keys

- **Work type:** Admin  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Missing or invalid answer key is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Missing or invalid answer key is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-008 — Create explanation field

- **Work type:** Admin  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Question explanation saves correctly

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Question explanation saves correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-009 — Create exam attempt

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt belongs to signed-in learner

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Attempt belongs to signed-in learner

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-010 — Persist exam question order

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt retains its question sequence

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Attempt retains its question sequence

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-011 — Save selected answers

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Answers persist in correct attempt

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Answers persist in correct attempt

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-012 — Persist remaining exam time

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Timer state survives refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Timer state survives refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-013 — Calculate final exam score

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Score matches stored answer key

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Score matches stored answer key

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-014 — Store completed attempt

- **Work type:** Backend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Result persists after submission

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Result persists after submission

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-015 — Implement exam start screen

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Authorized learner can begin exam

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Authorized learner can begin exam

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-016 — Implement question navigation

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Learner moves between exam questions

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Learner moves between exam questions

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-017 — Implement mark-for-review action

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Marked questions are retained

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Marked questions are retained

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-018 — Display remaining timer

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Timer is displayed accurately

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Timer is displayed accurately

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-019 — Implement exam submission action

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Final submission is acknowledged

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Final submission is acknowledged

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-020 — Display exam result

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Score is shown from saved attempt

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Score is shown from saved attempt

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-021 — Display answer explanation

- **Work type:** Frontend  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Approved explanation is shown after exam

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Approved explanation is shown after exam

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-022 — Test exam timer expiry

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt submits or ends under approved rule

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Attempt submits or ends under approved rule

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-023 — Test exam answer persistence

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Answers survive refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Answers survive refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-024 — Test correct answer scoring

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Correct answer score is accurate

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Correct answer score is accurate

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-025 — Test incomplete exam submission

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Unanswered question follows approved rule

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unanswered question follows approved rule

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-026 — Test cross-user exam attempt access

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Unauthorized account is denied

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unauthorized account is denied

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PMP-027 — Test paid plan exam entitlement

- **Work type:** QA  
- **Priority / phase:** P2 / 5. PMP last  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Only approved authorized plan can access

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Only approved authorized plan can access

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
