# PMwaypoint — Claude Code QA handoff pack

This pack was prepared from the supplied `Archive.zip`, `PMwaypoint_Module_Wise_Microtask_Tracker_V2.xlsx`, and `Pasted markdown.md` security checklist. It is intended to be copied into the PMwaypoint repository and used by Claude Code as the QA execution contract.

## What is included

- `CLAUDE.md` — task-specific Claude Code operating brief and workflow.
- `AGENTS.md` — standing repository safety, scope, evidence and QA rules.
- `docs/qa/00_PROJECT_ANALYSIS.md` — project architecture, source map and audit observations.
- `docs/qa/01_MASTER_QA_PLAN.md` — end-to-end plan, release gates, priorities and sequencing.
- `docs/qa/02_BUSINESS_LOGIC_AND_RELEASE_RULES.md` — release-policy logic separated from observed code behavior.
- `docs/qa/03_TEST_ENVIRONMENT_AND_DATA_SAFETY.md` — safe environment, persona/data setup and prohibited actions.
- `docs/qa/04_CLAUDE_CODE_EXECUTION_RUNBOOK.md` — copy-ready staged prompts/workflow for Claude Code.
- `docs/qa/05_EVIDENCE_AND_DEFECT_TEMPLATES.md` — reusable result, defect and approval templates.
- `docs/qa/06_RISK_REGISTER_AND_OPEN_DECISIONS.md` — confirmed discrepancies and decisions that must remain open.
- `docs/qa/07_FULL_TASK_CATALOG.md` — all 462 tracker rows, verbatim IDs, owners, phases and acceptance checks.
- `docs/qa/modules/` — 13 module-specific plans with business logic and task-by-task QA steps.

## Install into the project

1. Make a backup or branch before merging files.
2. Copy `CLAUDE.md` and `AGENTS.md` to the repository root, replacing the older root instructions only after reviewing them. The older `CLAUDE.md` described an unrelated COR-01–COR-08 visual correction pass and is stale for this new module-wise QA assignment.
3. Copy `docs/qa/` into the repository's `docs/` directory.
4. Keep the original spreadsheet as the status source of truth. Do not replace it with this generated text catalogue.
5. Start Claude Code with `Read CLAUDE.md, AGENTS.md, and docs/qa/README.md. Do not change application code yet. Perform the read-only preflight described in the runbook.`

## Important audit observation

The supplied release plan requires one successful Daily Challenge AI evaluation per authenticated member per Asia/Dhaka calendar day. In the archived code, `AiGateway` compares AI request creation timestamps to UTC midnight, and the migration default for `max_reviews_per_user_daily` is 10. These facts do not prove what value is currently published in a staging database, but they do mean the Dhaka boundary and cap=1 requirements must be verified before those tracker tasks can pass. See the risk register.

## Status semantics

`Not Run`, `Pass`, `Fail`, `Blocked`, `Deferred`, and `N/A approved` are used in this pack. `N/A approved` requires a named approver and evidence. A hidden button is not proof of authorization; a test failure is not permission for Claude to deploy or perform destructive cleanup.

## Source boundaries

The tracker and release-plan statements are the approved acceptance basis. The archive is the basis for observed project architecture and current code locations. Where the plan and code differ, this pack flags the discrepancy; it does not silently rewrite business rules or presume the code is correct.
