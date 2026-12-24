# Master QA plan and execution order

## 1. Objective

Verify the approved Free-launch scope and its safeguards using the exact IDs/acceptance checks in the supplied tracker. The goal is an evidence-backed release recommendation for the designated decision owner, not a code-coverage percentage or an unverified green build.

## 2. Workload and release phases

| Priority | Count | Phase | Release meaning |
|---|---:|---|---|
| P0 | 277 | 1. Pre-release | Must be verified before launch approval, or the affected feature must be disabled/exception approved by the decision owner. |
| P0 | 16 | 2. Deploy / monitor | Only after go/no-go approval and an authorized deployment. |
| P1 | 133 | 3. Staging / next | Next development/staging backlog; not a Free-launch blocker. |
| P2 | 11 | 4. Paid release | Paid functionality; not in Free release. |
| P2 | 25 | 5. PMP last | PMP work follows other modules and paid/plan work. |
| **Total** | **462** |  | P0 293; P1 133; P2 36. |

The dashboard target is 25 December 2026. It is a target check date, not a guarantee or approval. Final decision is assigned to Aminul in the tracker and is pending in the uploaded snapshot.

## 3. Safe execution sequence

### Phase 0 — Read-only preflight (before any test or write)

1. Verify repository, branch and commit; record `git status --short` and relevant diffs.
2. Read root `CLAUDE.md`, `AGENTS.md`, this plan and the target module plan.
3. Verify PHP 8.3+, Composer, Node and package manager versions. The package requires PHP `^8.3`.
4. Inspect `phpunit.xml`; confirm tests use SQLite `:memory:` and test-specific cache paths.
5. Establish whether commands outside PHPUnit could use an application `.env`, cached configuration, PostgreSQL or production-connected services. Do not dump secret values.
6. Check `COMING_SOON_ENABLED` and derive actual application URL prefix (`/home` may be active).
7. Confirm mail, SMS, queue, storage, AI and payment integrations are faked/sandboxed.
8. Confirm no production data/credentials are mounted in the QA environment.

**Exit gate:** all runtime/data boundaries are known. Otherwise stop and report the exact blocker.

### Phase 1 — Backup, inventory, cleanup approval

Run cleanup inventory first, then database and uploaded-file backup, then a restore test in isolated staging. Identify synthetic/test records by exact IDs and dependency graph. Submit the exact proposed deletion/archive list for Aminul approval. Only after approval may the approved action be rehearsed in staging and verified. Preserve genuine accounts, posts, comments, reactions, attachments, course progress and other dependent records.

**Exit gate:** successful backup and restore evidence, exact approved IDs, no ambiguity about ownership/dependencies.

### Phase 2 — Security, auth, core and Free entitlements

Execute all applicable P0 task IDs in these modules:

1. Security and AI controls (`SEC-001`–`SEC-045`)
2. Sign in and sign up (`AUT`/auth task IDs as provided in the catalog)
3. Core platform
4. Plans and payment P0 checks
5. Community P0 checks
6. Profile and Resume P0 checks
7. News and Insights
8. Daily Challenge
9. AI Interview gates
10. Courses gates and cleanup
11. PMP public denial gates
12. Release/deployment phase-1 preparation

The module-by-module file order follows the workbook's order. Do not skip a P0 item because another test appears similar; preserve the exact acceptance check.

**Exit gate:** every applicable P0 phase-1 task has evidence or is explicitly Blocked/Fail with owner and impact; all blockers have an approved disposition. No automatic waiver.

### Phase 3 — Release review and go/no-go

Prepare a sign-off packet showing P0 results, open blockers, scope disabled, known limitations, verified backup/restore, test run summary and rollback. Aminul records go/no-go and date/time. Claude Code must not make this decision. If no explicit approval is present, phase 2 production tasks remain unexecuted.

### Phase 4 — Deploy/monitor (16 P0 tasks)

Only after approval and an authorized release:

- Deploy the approved version.
- Run the production smoke checks with approved synthetic accounts/records.
- Verify disabled AI/payment/PMP gates remain closed.
- Verify no dummy data has reappeared.
- Remove production smoke artifacts only with exact approval and auditable record IDs.
- Monitor errors, generation jobs, evaluation usage/cost and member feedback.

Stop and trigger rollback/feature disable if a critical issue threatens authentication, authorization, privacy, data integrity, checkout control, or core Free workflows.

### Phase 5 — P1 staging/next

The 133 P1 tasks are planned for staging/next. Validate implementation only after the product owner authorizes that work. Keep unfinished flows internal-only and ensure no premature public links or APIs expose them.

### Phase 6 — P2 paid release, then PMP last

The 11 phase-4 paid-release tasks require explicit payment/plan authorization and an isolated gateway sandbox. The 25 PMP tasks belong to the final phase. Do not enable paid checkout or PMP public access during the Free launch QA.

## 4. Test strategy

Use multiple test layers and keep claims distinct:

- **Static/source review:** routes, middleware, configs, migrations, service logic, ownership checks, upload validation, output encoding and secrets scanning.
- **Automated unit/feature tests:** Laravel PHPUnit tests using the project’s test config and fakes.
- **Frontend checks:** lint, typecheck, production build, browser behavior and responsive checks.
- **Integration staging checks:** real routing, session/cookie behavior, storage, scheduler/queue, email, approved provider sandbox and observability.
- **Release smoke tests:** approved production synthetic user workflows, only after deployment authorization.

A source-code match is not a runtime pass. A passing PHPUnit suite is not a production deployment pass. A hidden menu item is not an authorization pass. A screenshot is not proof of data persistence.

## 5. Persona matrix

| Persona | Purpose | Must not be used for |
|---|---|---|
| Guest | Public pages, registration entry, access denial | Member-only workflows |
| Free Member A | Normal Free experience and record ownership | Admin actions |
| Free Member B | Cross-user access denial and object ownership | Owner mutation of A data |
| Admin/Staff QA | Approved admin workspaces, audit records and master data | Bypassing approval or production restrictions |
| Paid sandbox member (optional) | Paid entitlement comparison in non-live sandbox | Real checkout or actual charges |

Each persona must be synthetic and dedicated to the test environment. Never reuse real member credentials.

## 6. Test result rules

- `Pass`: acceptance is demonstrated with reproducible evidence.
- `Fail`: tested behavior contradicts acceptance or produces unsafe side effects.
- `Blocked`: cannot test because a prerequisite/decision/environment is missing.
- `Deferred`: task belongs to a later phase or has not been authorized.
- `N/A approved`: genuinely inapplicable, approved by a named owner, with evidence and reason.
- `Open`/`In Progress`: not yet executed or currently being investigated in the source workbook.

Do not use `Pass` for “code exists”, “test not run”, “UI hidden”, “no error noticed”, or “looks okay”.

## 7. Defect severity and stop rules

- **Critical / P0:** authentication bypass, cross-user private-data access, admin/API access by Free member, secret disclosure, unsafe data deletion, live checkout when disabled, AI overrun/cost control bypass, backup/restore failure, or inability to roll back.
- **High:** core sign-in, profile, community, content or Daily Challenge behavior blocks the approved Free flow; data integrity or privacy risk exists.
- **Medium:** module-level defect without direct privacy/security impact but with meaningful usability or functional impact.
- **Low:** cosmetic/informational issue with no material functional effect.

Stop immediately if the environment may be production-connected, a real provider/payment operation could occur, the target record is not approved, or a check would expose private data.

## 8. Daily Challenge dedicated acceptance sequence

The Daily Challenge quota requirements deserve separate evidence:

1. Resolve the configured per-user cap in the target environment; it must be one for the Free launch.
2. Use a test clock and test data around Asia/Dhaka midnight (UTC+06:00), not just UTC midnight.
3. Submit one valid evaluation for Member A; verify one request is accepted and result persisted.
4. Submit another with a different request key for Member A on the same Dhaka date; verify denial/no additional provider call.
5. Repeat two different-key requests concurrently against the same member; verify no more than one reservation/provider operation is admitted. Use a database engine with reliable row locking for this concurrency assertion.
6. Force a provider failure with a fake; verify the failure is terminal/recoverable and the member can retry according to the approved idempotency model without burning the successful-use quota.
7. Retry the same request key; confirm a prior receipt is returned and no duplicate provider call is made.
8. Advance to the next Dhaka calendar date while still within the same UTC date window where possible; verify a fresh allowance is available only at the Dhaka boundary.
9. Use Member B; verify B has an independent quota.
10. After the evaluation cap is used, verify answer submission remains possible if that is the approved policy.
11. Keep archive evaluation eligibility Blocked until Aminul confirms it.

Do not pass these tasks unless the code and effective config meet the release rule, not merely because generic rate limiting exists.

## 9. Suggested daily work batching

Use short, reviewable batches (one module or a small related task group) rather than asking Claude to execute 462 tests in one context. After each batch, update the evidence tracker, summarize defects and wait for the user/owner to authorize the next scope. Do not promise background execution.
