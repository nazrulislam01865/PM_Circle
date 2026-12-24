# 05. Plans, entitlements and payment controls

**Tracker module:** Plans and payment  
**Task count:** 48 (P0: 17; P1: 20; P2: 11)  
**Tracker owner(s):** Nazrul  
**Execution phases:** 1. Pre-release: 17; 3. Staging / next: 20; 4. Paid release: 11

## Business logic and expected system behavior

An account with no eligible paid subscription or active dated complimentary paid grant resolves to the intrinsic `free` plan. `ActivateFreeMembership` advances onboarding but explicitly does not create a paid subscription. `CurrentMemberPlan` prioritizes verified active paid terms, then eligible dated complimentary terms, then Free. Feature access is computed from the published membership-module-access matrix when present, falling back to the code defaults in `config/module-access.json`. Payment amounts/status are server-controlled; the checkout service and gateway adapter decide whether checkout can proceed.

## QA scope and release boundary

P0 pre-release tasks must confirm every eligible user gets Free access, paid-only operations stay denied, and the release has no live checkout or charge. P1 is staging/next; P2 is paid release. Do not activate provider live mode or submit real payment details during QA.

## Code locations to inspect

- `app/Domain/Identity/Actions/ActivateFreeMembership.php`
- `app/Domain/Billing/Queries/CurrentMemberPlan.php`
- `app/Domain/Billing/Queries/MemberFeatureAccess.php`
- `app/Domain/Billing/Queries/ModuleAccess.php`
- `app/Domain/Billing/Payments/Services/PaymentCheckoutService.php`
- `app/Domain/Billing/Payments/Services/PaymentSettlementService.php`
- `app/Domain/Billing/Payments/Services/PaymentGatewayManager.php`
- `config/module-access.json`
- `config/payments.php`
- `config/pmwaypoint.php`
- `config/pm-ai.php`
- `routes/application.php`
- `routes/web.php`

## Existing automated tests to inspect first

- `tests/Feature/Billing/MembershipFoundationTest.php`
- `tests/Feature/Billing/MembershipResolverQueryTest.php`
- `tests/Feature/Billing/MembershipLifecycleTest.php`
- `tests/Feature/Billing/PlanAccessCriteriaTest.php`
- `tests/Feature/Billing/CentralPaymentTest.php`
- `tests/Feature/Billing/MemberBillingViewsTest.php`
- `tests/Feature/Billing/AiPaymentFreeRefillTest.php`

## Module-specific execution notes

Verify the effective, resolved runtime flags without displaying secret values. The release policy says no live checkout/charge even if a test or admin configuration can enable payment features. Use fake/unconfigured gateways or provider sandbox credentials approved for test use; ensure no real charge is possible.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### PLAN-001 — Create or verify Free plan

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free plan has stable ID

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Free plan has stable ID

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-002 — Assign new users Free plan

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** New account receives Free entitlement

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** New account receives Free entitlement

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-003 — Migrate eligible existing users to Free

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Admin roles and genuine records are preserved

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Admin roles and genuine records are preserved

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-004 — Define guest feature access

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Guest access matches approved policy

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Guest access matches approved policy

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-005 — Define Free feature access

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Approved non-AI modules are allowed

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Approved non-AI modules are allowed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-006 — Block Free resume generation

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public API denies before model call

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Public API denies before model call

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-007 — Block Free interview generation

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public API denies before model call

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Public API denies before model call

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-008 — Block Free PMP exam access

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public API denies protected exam route

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Public API denies protected exam route

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-009 — Block Free personalized course generation

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public API denies before model call

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Public API denies before model call

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-010 — Deny unknown feature IDs

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Unrecognized feature is denied

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Unrecognized feature is denied

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-011 — Disable live checkout endpoint

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No public user can initiate payment

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** No public user can initiate payment

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-012 — Hide checkout action

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public UI has no active checkout

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Public UI has no active checkout

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-013 — Hide unapproved paid prices

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No unapproved pricing is advertised

**QA procedure**
1. Collect the evidence required by the preceding QA tasks and identify the named decision owner.
2. Request explicit approval for the exact scope/IDs/action; do not treat a verbal assumption or a green test run as approval.
3. Record approver, decision, timestamp, scope, exceptions and evidence link in the tracker.
4. If no approval exists, keep the dependent task Blocked and do not proceed.

**Acceptance criteria:** No unapproved pricing is advertised

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-014 — Test Free access to community

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member can participate

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member can participate

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-015 — Test Free access to news

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member can read articles

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member can read articles

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-016 — Test Free access to daily challenge

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member can submit an answer

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member can submit an answer

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-017 — Test direct disabled AI endpoint

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Server denies request without provider cost

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Server denies request without provider cost

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-018 — Define future plan IDs

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Plan IDs can be configured without code changes

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Plan IDs can be configured without code changes

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-019 — Define configurable feature limits

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Quotas are stored per plan

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Quotas are stored per plan

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-020 — Create subscription state model

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Active, expired and cancelled states are supported

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Active, expired and cancelled states are supported

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-021 — Create usage ledger

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Feature calls have user and usage reference

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Feature calls have user and usage reference

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-022 — Define upgrade entitlement rule

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Verified upgrade activates approved permissions

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Verified upgrade activates approved permissions

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-023 — Define downgrade entitlement rule

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Permissions revert at approved effective date

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Permissions revert at approved effective date

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-024 — Define expiry entitlement rule

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Expired paid permission is revoked

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Expired paid permission is revoked

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-025 — Create plan configuration screen

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Authorized admin can configure plan rules

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Authorized admin can configure plan rules

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-026 — Define gateway adapter contract

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Provider can be selected later

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Provider can be selected later

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-027 — Create payment order record

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Order has internal ID and plan reference

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Order has internal ID and plan reference

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-028 — Store payment amount server-side

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Client amount cannot override server amount

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Client amount cannot override server amount

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-029 — Store gateway reference

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Provider reference maps to order

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** Provider reference maps to order

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-030 — Store payment status

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Pending, success, failure and cancellation are distinct

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Pending, success, failure and cancellation are distinct

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-031 — Design webhook signature validation

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Only verified events are accepted

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Only verified events are accepted

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-032 — Design webhook deduplication

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Same event cannot grant entitlement twice

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Same event cannot grant entitlement twice

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-033 — Design payment reconciliation

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Order status can be verified with gateway

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Order status can be verified with gateway

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-034 — Require verified settlement for entitlement

- **Work type:** Backend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Browser redirect alone cannot grant paid access

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Browser redirect alone cannot grant paid access

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-035 — Prepare billing history view

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Transaction reference and status have a gated view

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Transaction reference and status have a gated view

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-036 — Prepare receipt view

- **Work type:** Frontend  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Gated receipt shows transaction reference

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Gated receipt shows transaction reference

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-037 — Prepare refund support workflow

- **Work type:** Admin  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Refund request can be recorded

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Refund request can be recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-038 — Confirm provider selection

- **Work type:** Approval  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Aminul approves gateway before integration

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Aminul approves gateway before integration

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-039 — Confirm paid plan configuration

- **Work type:** Approval  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Aminul approves prices, currency, limits and rules

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Aminul approves prices, currency, limits and rules

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-040 — Test sandbox payment success

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Verified success grants right entitlement

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Verified success grants right entitlement

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-041 — Test sandbox payment cancellation

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Cancelled payment grants no entitlement

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Cancelled payment grants no entitlement

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-042 — Test sandbox payment failure

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Failed payment grants no entitlement

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Failed payment grants no entitlement

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-043 — Test sandbox payment timeout

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Pending status reconciles correctly

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Pending status reconciles correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-044 — Test invalid webhook signature

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Unverified event is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unverified event is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-045 — Test duplicate webhook

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Duplicate event has no second effect

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Duplicate event has no second effect

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-046 — Test mismatched webhook amount

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Mismatched amount does not grant entitlement

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Mismatched amount does not grant entitlement

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-047 — Test subscription expiry

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Paid entitlement expires correctly

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Paid entitlement expires correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### PLAN-048 — Test subscription restoration

- **Work type:** QA  
- **Priority / phase:** P2 / 4. Paid release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Verified renewal restores permission

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Verified renewal restores permission

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
