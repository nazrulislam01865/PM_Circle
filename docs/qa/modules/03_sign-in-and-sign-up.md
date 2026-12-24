# 03. Sign in and sign up

**Tracker module:** Sign in and sign up  
**Task count:** 19 (P0: 19; P1: 0; P2: 0)  
**Tracker owner(s):** Nazrul  
**Execution phases:** 1. Pre-release: 19

## Business logic and expected system behavior

Authentication uses Laravel Fortify with project-specific member and admin entry points. The codebase also has email verification/login-code flows and a configurable mobile-verification step. Signup onboarding is multi-step; completion of the member path must not accidentally grant admin privileges. Login responses and logout routing are role-aware. Invalid credentials should not reveal whether an email belongs to an account. Existing tests indicate that a passwordless challenge is not usable until delivery is confirmed, and configured two-factor authentication remains required.

## QA scope and release boundary

All 19 tracker tasks are P0 pre-release. Verify guest registration, existing-member sign-in, sign-out, verification, reset/recovery and role separation with synthetic accounts only.

## Code locations to inspect

- `app/Actions/Fortify/CreateNewUser.php`
- `app/Actions/Fortify/ResetUserPassword.php`
- `app/Concerns/PasswordValidationRules.php`
- `app/Http/Controllers/Auth/EmailVerificationCodeController.php`
- `app/Http/Controllers/Auth/MemberLoginCodeController.php`
- `app/Http/Controllers/Auth/MobileVerificationController.php`
- `app/Http/Responses/RoleAwareLoginResponse.php`
- `app/Http/Responses/RoleAwareLogoutResponse.php`
- `app/Http/Middleware/AuthenticateMemberSession.php`
- `app/Http/Middleware/EnsureOnboarded.php`
- `config/fortify.php`
- `config/auth.php`
- `routes/application.php`

## Existing automated tests to inspect first

- `tests/Feature/Auth/MemberEmailLoginTest.php`
- `tests/Feature/Auth/SignupPersonalDetailsTest.php`
- `tests/Feature/Auth/SignupMobileVerificationTest.php`
- `tests/Feature/Auth/LogoutRoutingTest.php`

## Module-specific execution notes

Never use real personal phone numbers, production email inboxes, real passwords or live SMS credentials. Use the Laravel test mail/HTTP fakes for automated checks; use dedicated staging test inboxes and numbers only when an end-to-end delivery check is authorized.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### AUTH-001 — Test valid registration

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** New account is created

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** New account is created

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-002 — Test required registration fields

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Empty mandatory field is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Empty mandatory field is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-003 — Test invalid email registration

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid email is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid email is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-004 — Test duplicate email registration

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Existing email does not create another account

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Existing email does not create another account

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-005 — Test password validation

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid password is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid password is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-006 — Test email verification if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Correct token verifies intended account

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Correct token verifies intended account

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-007 — Test expired verification token if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Expired token is rejected

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Expired token is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-008 — Test valid sign-in

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Correct credentials open member area

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Correct credentials open member area

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-009 — Test invalid sign-in

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Wrong password does not authenticate

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Wrong password does not authenticate

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-010 — Test sign-out

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Member session is no longer authorized

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Member session is no longer authorized

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-011 — Test password reset request

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Reset request returns safe response

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Reset request returns safe response

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-012 — Test valid password reset

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** New password works

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** New password works

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-013 — Test expired reset token

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Expired token cannot change password

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Expired token cannot change password

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-014 — Test reused reset token

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Used token cannot change password again

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Used token cannot change password again

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-015 — Test session expiry

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Expired session returns to sign-in

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Expired session returns to sign-in

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-016 — Test registration on mobile

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Form submits at phone width

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Form submits at phone width

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-017 — Test sign-in on mobile

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Form submits at phone width

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Form submits at phone width

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-018 — Test guest access to member page

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Guest is denied or redirected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Guest is denied or redirected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### AUTH-019 — Test new member role

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** New account has no admin privilege

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** New account has no admin privilege

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
