# 10. AI Interview Preparation

**Tracker module:** AI Interview Preparation  
**Task count:** 33 (P0: 3; P1: 30; P2: 0)  
**Tracker owner(s):** Pritha  
**Execution phases:** 1. Pre-release: 3; 3. Staging / next: 30

## Business logic and expected system behavior

Interview setup, attempts, questions, answers and evaluations are stored separately from general profile data. The AI feature catalog marks interview answer review as a Plus-level operation and the published module-access matrix controls eligible question-count options and feedback features. Request context must be tied to the authenticated member's own attempt/answer, and AI evaluation requires explicit consent. The release plan is stricter than the eventual paid-feature matrix: public interview entry and generation endpoints must remain unavailable to Free users until plans/payment are approved.

## QA scope and release boundary

Three P0 pre-release tasks are launch gates. The remaining 30 P1 tasks are staging/next implementation and QA only after that feature is approved for development. Do not make the interview flow public as part of the Free launch.

## Code locations to inspect

- `app/Http/Controllers/Interview/InterviewController.php`
- `app/Domain/Interview/InterviewAiReview.php`
- `app/Domain/Interview/PracticeRubric.php`
- `app/Domain/Interview/PracticeSettings.php`
- `app/Domain/Interview/QuestionCatalog.php`
- `app/Domain/AI/Services/AiGateway.php`
- `app/Domain/AI/Services/AiExecutionService.php`
- `app/Domain/Billing/Queries/MemberFeatureAccess.php`
- `config/module-access.json`
- `routes/application.php`

## Existing automated tests to inspect first

- `tests/Feature/Interview/InterviewPrototypeFlowTest.php`
- `tests/Feature/Interview/InterviewAdminCatalogTest.php`
- `tests/Feature/AI/InterviewAiReviewTest.php`

## Module-specific execution notes

First prove the Free user sees no public generate/start action, then test direct protected page/API calls. For future P1 flow tests, use staging and synthetic attempts; cover owner boundaries, saved progress, consent, schema validation, timeout recovery and text-only fallback when microphone access is unavailable. Do not call a live AI provider.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### INT-001 — Hide public interview entry

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member sees no active generation action

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Free member sees no active generation action

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-002 — Test direct interview URL

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member cannot open protected session

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member cannot open protected session

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-003 — Test direct interview generation API

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public request is denied

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Public request is denied

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-004 — Review interview prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Screen-level gaps are documented

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Screen-level gaps are documented

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-005 — Implement job role selection

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Selected role is captured

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Selected role is captured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-006 — Implement experience level selection

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Selected level is captured

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Selected level is captured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-007 — Implement skill selection

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Selected skills are captured

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Selected skills are captured

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-008 — Create interview attempt

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt belongs to signed-in member

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Attempt belongs to signed-in member

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-009 — Generate interview question set

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Questions match role and configured count

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Questions match role and configured count

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-010 — Validate generated questions

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Invalid output is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Invalid output is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-011 — Display interview question

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Correct current question is shown

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Correct current question is shown

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-012 — Implement text answer field

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Member can submit text

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Member can submit text

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-013 — Implement voice answer if supported

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Microphone recording requires permission

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Microphone recording requires permission

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-014 — Save interview answer

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Answer is linked to correct attempt

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Answer is linked to correct attempt

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-015 — Show session progress

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Current question and total are accurate

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Current question and total are accurate

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-016 — Score answer using rubric

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Score follows configured criteria

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Score follows configured criteria

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-017 — Validate evaluation output

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Invalid score/feedback schema is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Invalid score/feedback schema is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-018 — Display question feedback

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Feedback is shown for correct answer

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Feedback is shown for correct answer

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-019 — Display final interview score

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Score summary matches saved attempt

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Score summary matches saved attempt

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-020 — Display interview history

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Own attempts are listed

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Own attempts are listed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-021 — Persist unfinished attempt

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt can resume from saved state

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Attempt can resume from saved state

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-022 — Test interview early exit

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Incomplete attempt is handled

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Incomplete attempt is handled

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-023 — Test resume interview

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Session resumes at correct question

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Session resumes at correct question

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-024 — Test role-specific question generation

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Question set matches selected role

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Question set matches selected role

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-025 — Test configured question count

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Generated count matches configuration

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Generated count matches configuration

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-026 — Test empty answer

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Empty answer receives clear handling

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Empty answer receives clear handling

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-027 — Test long answer

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Long answer is safely bounded

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Long answer is safely bounded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-028 — Test microphone denial if supported

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Text fallback or clear guidance appears

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Text fallback or clear guidance appears

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-029 — Test interview provider timeout

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Attempt remains recoverable

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Attempt remains recoverable

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-030 — Test scoring consistency

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Comparable samples follow rubric

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Comparable samples follow rubric

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-031 — Test cross-user attempt access

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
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

### INT-032 — Test interview prompt injection

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Answer cannot override scoring rules

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Answer cannot override scoring rules

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### INT-033 — Minimize interview personal data

- **Work type:** Security  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Only needed input goes to AI provider

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Only needed input goes to AI provider

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
