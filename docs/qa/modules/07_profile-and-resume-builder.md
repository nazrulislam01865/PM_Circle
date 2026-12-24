# 07. Profile and Resume Builder

**Tracker module:** Profile and Resume Builder  
**Task count:** 43 (P0: 14; P1: 29; P2: 0)  
**Tracker owner(s):** Pritha  
**Execution phases:** 1. Pre-release: 14; 3. Staging / next: 29

## Business logic and expected system behavior

The profile stores professional identity fields, section-level privacy preferences, profile media, and resume-related metadata. `Profile` hides the encrypted `private_resume_document` field from normal model serialization. Resume export uses private/no-store response headers and a dedicated rendering pipeline. AI resume analysis/rewrite is a separate capability: AI request creation records explicit consent, and the worker rechecks that consent before dispatch. The launch plan keeps the profile live while the AI Resume Builder remains internal-only until plans/payment are approved.

## QA scope and release boundary

14 P0 checks are pre-release; 29 P1 tasks are staging/next. Test public profile visibility separately from private resume draft/document access. AI resume routes must remain internal-only per release plan.

## Code locations to inspect

- `app/Http/Controllers/Settings/ProfileController.php`
- `app/Http/Controllers/Settings/ProfileEntryController.php`
- `app/Http/Controllers/Settings/GrowthProfileSectionController.php`
- `app/Domain/Identity/Services/MemberProfileAccess.php`
- `app/Domain/Identity/Services/ProfileFieldPrivacy.php`
- `app/Domain/Identity/Services/ProfileEditorSaveService.php`
- `app/Domain/Identity/Services/ResumeDocument.php`
- `app/Domain/Identity/Services/ResumeExport.php`
- `app/Models/Profile.php`
- `app/Models/ProfileResume.php`
- `app/Http/Controllers/Account/ResumeAssistantController.php`
- `app/Http/Controllers/AI/AiResumeDraftController.php`
- `app/Domain/AI/Services/AiSubjectContext.php`
- `app/Domain/AI/Services/AiGateway.php`

## Existing automated tests to inspect first

- `tests/Feature/Members/FullMemberProfileTest.php`
- `tests/Feature/Members/MemberProfileAccessTest.php`
- `tests/Feature/Settings/ProfileFieldPrivacyTest.php`
- `tests/Feature/Settings/ProfileCoverageTest.php`
- `tests/Feature/Settings/CvProfileImportTest.php`
- `tests/Feature/Account/ResumeAssistantBuilderTest.php`
- `tests/Feature/Account/ResumeAiWorkspaceIntegrationTest.php`

## Module-specific execution notes

All CV/profile examples must be synthetic. A two-member privacy test must cover profile fields, attached resume documents, export responses, import drafts and AI request history. For AI consent, test consent present, consent absent and consent revoked before a queued worker runs. Never open or export a real member CV during QA.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### PRO-001 — Test member profile view

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Own profile loads

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Own profile loads

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-002 — Test profile name update

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Updated name persists on refresh

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Updated name persists on refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-003 — Test profile contact update

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Allowed editable contact fields persist

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Allowed editable contact fields persist

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-004 — Test profile career details update

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Career fields persist

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Career fields persist

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-005 — Test profile field validation

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid field is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid field is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-006 — Test avatar upload

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Valid avatar displays

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Valid avatar displays

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-007 — Test avatar removal

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Profile returns to default avatar

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Profile returns to default avatar

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-008 — Test profile privacy settings if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Visibility follows selected setting

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Visibility follows selected setting

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-009 — Test account deletion or support request flow

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Existing approved request flow works

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Existing approved request flow works

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-010 — Test profile on mobile

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Profile fits phone width

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Profile fits phone width

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-011 — Display Free membership status

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Member sees current Free plan

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Member sees current Free plan

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-012 — Show Resume Builder as unavailable

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public member cannot begin AI workflow

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Public member cannot begin AI workflow

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-013 — Test direct Resume Builder URL

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public member cannot enter protected module

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Public member cannot enter protected module

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-014 — Test direct resume generation API

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public call returns denial

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Public call returns denial

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-015 — Review Resume Builder prototype

- **Work type:** Refinement  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Screen gaps are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Screen gaps are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-016 — Connect profile details to resume draft

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Existing profile fields prefill correctly

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Existing profile fields prefill correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-017 — Build CV upload control if supported

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Accepted file can be selected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Accepted file can be selected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-018 — Validate CV file before parsing

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Invalid document is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Invalid document is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-019 — Extract supported CV content

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Synthetic CV produces expected fields

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Synthetic CV produces expected fields

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-020 — Create resume draft endpoint

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Draft is linked to current member

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Draft is linked to current member

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-021 — Implement editable personal details

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Edited details are shown

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Edited details are shown

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-022 — Implement editable experience section

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Experience entries can be edited

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Experience entries can be edited

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-023 — Implement editable education section

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Education entries can be edited

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Education entries can be edited

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-024 — Implement editable skills section

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Skills can be edited

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Skills can be edited

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-025 — Save resume draft

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Saved draft persists after refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Saved draft persists after refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-026 — Save resume versions

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Previous version remains recoverable

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Previous version remains recoverable

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-027 — Generate AI suggestions

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Structured suggestions reference provided facts

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Structured suggestions reference provided facts

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-028 — Reject fabricated credentials

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Suggestions do not invent qualifications

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Suggestions do not invent qualifications

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-029 — Display AI suggestion

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Suggestion is clearly distinguished from draft

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Suggestion is clearly distinguished from draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-030 — Implement accept suggestion

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Accepted change updates draft

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Accepted change updates draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-031 — Implement reject suggestion

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Rejected change leaves draft unchanged

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Rejected change leaves draft unchanged

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-032 — Implement resume preview

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Preview reflects current draft

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Preview reflects current draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-033 — Generate resume export

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Export contains current approved draft

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Export contains current approved draft

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-034 — Implement download action

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Member can download generated file

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Member can download generated file

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-035 — Implement resume deletion

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Own draft is removable

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Own draft is removable

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-036 — Test empty profile resume input

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Clear missing-field guidance appears

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Clear missing-field guidance appears

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-037 — Test long CV import

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Supported long CV is parsed within limits

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Supported long CV is parsed within limits

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-038 — Test invalid resume file

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Invalid file returns useful error

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid file returns useful error

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-039 — Test AI resume timeout

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** UI shows recoverable failure

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** UI shows recoverable failure

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-040 — Test resume export accuracy

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Downloaded content matches approved preview

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Downloaded content matches approved preview

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-041 — Test cross-user resume draft request

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Private draft cannot be accessed

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Private draft cannot be accessed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-042 — Test resume prompt injection

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** CV text cannot override generation rules

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** CV text cannot override generation rules

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PRO-043 — Minimize personal data sent to AI

- **Work type:** Security  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Only necessary CV fields are transmitted

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Only necessary CV fields are transmitted

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
