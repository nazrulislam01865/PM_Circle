# Claude Code execution runbook

## 1. Stage 0 — Read-only preflight prompt

```text
Read CLAUDE.md, AGENTS.md and every docs/qa document listed in the README. Do not modify application code, database records, configuration or tracker statuses yet.

Perform a read-only preflight:
1. Record git status, branch and commit; preserve working-tree changes.
2. Verify PHP >= 8.3, Composer, Node and package manager versions.
3. Review phpunit.xml and identify what database/cache/mail/queue are used by tests.
4. Determine whether any non-PHPUnit Artisan command could connect to a cached or non-test DB. Do not expose secret values.
5. Determine actual route mounting and relevant feature flags without printing secrets.
6. Map the 13 module plans to current controllers, routes, services, models, migrations and existing tests.
7. Validate all 462 tracker IDs/acceptance statements and report missing/duplicate IDs or workbook mismatch.
8. Verify the Daily Challenge one-per-Dhaka-day risk and record exact source references.

Do not run migrations, seeders, provider calls, deployment or destructive operations. Produce a preflight report and stop.
```

## 2. Stage 1 — Module discovery prompt

Run once per module after preflight and review one module at a time:

```text
Work only on module [MODULE NAME] and its task IDs [ID RANGE/SET]. Read its module QA file.

Read-only discovery only: map every task to current route, middleware, controller, component, service/action, model, migration/config and existing automated test. For each task report whether the behavior is implemented, partially implemented, absent, or cannot be determined from the archive. Identify exact test commands to run. Do not edit code/data/settings and do not claim Pass. Call out any conflict between the tracker acceptance and current implementation.
```

## 3. Stage 2 — Focused automated QA prompt

```text
Execute the authorized automated checks for [TASK IDs] in [MODULE]. Confirm the test target is isolated before execution.

Use existing tests and fakes first. Add no implementation changes. Run the narrowest relevant PHPUnit test(s), frontend checks only when the code path is frontend-related, and necessary regression checks. Capture command, exit code, assertion outcome and any skipped/missing dependency. Verify the acceptance criteria exactly. If the environment cannot be proven safe, do not run it.

Update only the QA evidence file/report; do not change the application's business logic. Report each task as Pass, Fail, Blocked, Deferred or approved N/A with evidence.
```

## 4. Stage 3 — Controlled staging browser/API verification

```text
For task IDs [IDS], run only the explicitly authorized staging/browser/API scenarios from the module plan. Use qa-free-a, qa-free-b, qa-admin and qa-guest synthetic personas. Confirm the staging base URL, deployment commit and test-data ownership first.

Verify both UI and direct route/API authorization. Verify persistence after refresh and relevant database side effects. For files, use fixture documents. For AI/payment/email/SMS use approved fakes or sandbox integrations. Do not use production credentials or real personal data. Do not create/remove real production records.

Save sanitized evidence and update the exact tracker IDs. Stop on unexpected production connectivity, real provider activity, unauthorized data exposure or any destructive side effect.
```

## 5. Stage 4 — Defect diagnosis prompt

```text
For defect [DEFECT ID] linked to [TASK ID], diagnose the smallest root cause. Do not implement a fix yet.

Show the failing acceptance criterion, minimal reproduction using synthetic data, actual source path/line or test, expected vs actual result, severity, scope and safe fix options. Identify regression tests required. Do not alter data, config, deployment or application code. Stop and request implementation authorization.
```

## 6. Stage 5 — Authorized fix and retest prompt

Use only after the user/project owner explicitly authorizes the identified fix:

```text
Implement only the approved fix for [DEFECT ID] / [TASK ID]. First inspect git status and diffs; preserve unrelated work. Keep the patch minimal and within the approved module. Add/update focused tests for the exact acceptance behavior and a relevant negative case. Do not alter unrelated business logic, release flags or data. Run focused tests and regression/build checks appropriate to the touched surface. Report changed files, test commands/results and any remaining risks. Do not deploy.
```

## 7. Stage 6 — Release readiness report prompt

```text
Compile a release evidence report from current QA records. Calculate totals by priority and phase from the current tracker, not from this document's original snapshot. Include each P0 phase-1 task's result/evidence, all unresolved defects/blockers, disabled feature scope, data backup/restore evidence, rollback/feature-flag plan, test command results and open product decisions. Do not count Deferred/Blocked/N/A as Pass. Do not make the go/no-go decision; present it for Aminul's explicit decision.
```

## 8. Suggested sequence and batching

1. Phase 0 preflight; then module discovery.
2. Cleanup/backup and approval checks (read-only first).
3. Security/AI, authentication, core and Free entitlement gates.
4. Community, profile, Newsroom, Daily Challenge and feature-disable gates.
5. Course cleanup/catalog, PMP denial and release preparation.
6. Go/no-go evidence packet.
7. Phase 2 production tasks only after deployment approval.
8. P1 staging/next tasks, then P2 paid release, PMP last.

Do not pass a giant prompt to Claude Code asking it to “finish all 462” in one run. Run one module or coherent task group, review the evidence and defects, and then authorize the next batch.
