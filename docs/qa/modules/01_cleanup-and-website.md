# 01. Cleanup and public website

**Tracker module:** Cleanup and website  
**Task count:** 40 (P0: 40; P1: 0; P2: 0)  
**Tracker owner(s):** Nazrul  
**Execution phases:** 1. Pre-release: 40

## Business logic and expected system behavior

This module establishes a safe baseline before public release: inventory guest/member/admin URLs and exposed APIs; make verified backups of both database and uploaded files; restore into isolated staging; classify synthetic/test data; obtain written approval for exact record IDs; then remove/archive only approved test records and confirm genuine member content remains. The release plan requires a backup, restore test, Aminul approval of exact test IDs, and preservation of genuine data. A course cleanup is limited to exactly three approved test course IDs.

## QA scope and release boundary

Pre-release only. Cleanup is a protected data operation, not a general content purge. No production deletion is allowed until the exact ID list, backup, restore evidence, and explicit approval are present.

## Code locations to inspect

- `routes/web.php`
- `routes/application.php`
- `routes/launch.php`
- `app/Support/ApplicationPath.php`
- `app/Support/Admin/LaunchSettings.php`
- `app/Http/Controllers/PublicSite/ComingSoonController.php`
- `database/migrations/`
- `config/filesystems.php`
- `docs/PMwaypoint-Coming-Soon-QA.md`

## Existing automated tests to inspect first

- `tests/Feature/Launch/ComingSoonTest.php`
- `tests/Feature/Launch/LaunchRoutingTest.php`
- `tests/Feature/Launch/ComingSoonAdminTest.php`

## Module-specific execution notes

For inventory, derive both logical route names and actual mounted URL paths. The app can be mounted beneath `/home` when `COMING_SOON_ENABLED` is true; do not mistake the launch page at `/` for the whole app. For cleanup, use read-only ID discovery first. A delete/archive test belongs in staging with a verified restore point; never infer test records from names, email domains, timestamps, or apparent inactivity.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### CLN-001 — List public website pages

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Each public URL is recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Each public URL is recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-002 — List signed-in screens

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Each member screen is recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Each member screen is recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-003 — List admin screens

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Each admin route is recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Each admin route is recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-004 — List active APIs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Every exposed endpoint is classified

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Every exposed endpoint is classified

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-005 — Take database backup

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Backup file is stored securely

**QA procedure**
1. Confirm the environment is isolated staging and identify the exact database/storage scope; record a pre-operation snapshot identifier.
2. Run the approved backup or restore procedure using the project's documented operational command; do not invent a destructive command.
3. Verify artifact integrity and compare selected table/file counts plus sampled record relationships against the source snapshot.
4. Record where the backup is stored, who can access it, timestamp, integrity evidence and restore outcome; do not paste credentials or private records into the report.

**Acceptance criteria:** Backup file is stored securely

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-006 — Back up uploaded files

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Storage snapshot is available

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Storage snapshot is available

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-007 — Restore backup in staging

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Restored records match the backup

**QA procedure**
1. Confirm the environment is isolated staging and identify the exact database/storage scope; record a pre-operation snapshot identifier.
2. Run the approved backup or restore procedure using the project's documented operational command; do not invent a destructive command.
3. Verify artifact integrity and compare selected table/file counts plus sampled record relationships against the source snapshot.
4. Record where the backup is stored, who can access it, timestamp, integrity evidence and restore outcome; do not paste credentials or private records into the report.

**Acceptance criteria:** Restored records match the backup

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-008 — Identify dummy user IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Test accounts are separated from real users

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Test accounts are separated from real users

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-009 — Identify dummy post IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Real posts are excluded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Real posts are excluded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-010 — Identify dummy comment IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Real comments are excluded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Real comments are excluded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-011 — Identify dummy reaction IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Real reactions are excluded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Real reactions are excluded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-012 — Identify dummy attachment IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Real attachments are excluded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Real attachments are excluded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-013 — Identify the three test course IDs

- **Work type:** Audit  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Exactly three target courses are documented

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Exactly three target courses are documented

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-014 — Export test course records

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Lessons, questions and dependent records are included

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Lessons, questions and dependent records are included

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-015 — Check existing course enrollments

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Genuine learner progress is protected

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Genuine learner progress is protected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-016 — Submit deletion list for approval

- **Work type:** Approval  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Aminul approves exact record IDs before cleanup

**QA procedure**
1. Collect the evidence required by the preceding QA tasks and identify the named decision owner.
2. Request explicit approval for the exact scope/IDs/action; do not treat a verbal assumption or a green test run as approval.
3. Record approver, decision, timestamp, scope, exceptions and evidence link in the tracker.
4. If no approval exists, keep the dependent task Blocked and do not proceed.

**Acceptance criteria:** Aminul approves exact record IDs before cleanup

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-017 — Remove approved dummy comments

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Only approved comment IDs are affected

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Only approved comment IDs are affected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-018 — Remove approved dummy reactions

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Only approved reaction IDs are affected

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Only approved reaction IDs are affected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-019 — Remove approved dummy posts

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Only approved post IDs are affected

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Only approved post IDs are affected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-020 — Remove approved dummy files

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No genuine attachment is removed

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** No genuine attachment is removed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-021 — Remove approved dummy accounts

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No genuine account is removed

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** No genuine account is removed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-022 — Archive or delete first test course

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Approved first course is absent from catalog

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Approved first course is absent from catalog

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-023 — Archive or delete second test course

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Approved second course is absent from catalog

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Approved second course is absent from catalog

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-024 — Archive or delete third test course

- **Work type:** Database  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Approved third course is absent from catalog

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Approved third course is absent from catalog

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-025 — Check orphaned course records

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No orphan lesson, question or result remains

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** No orphan lesson, question or result remains

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-026 — Reconcile post-cleanup record counts

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Before and after counts match approvals

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Before and after counts match approvals

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-027 — Verify genuine accounts remain

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Sample genuine accounts still work

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Sample genuine accounts still work

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-028 — Verify genuine activity remains

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Real content and learner progress persist

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Real content and learner progress persist

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-029 — Remove dummy homepage banners

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Only approved banners remain

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Only approved banners remain

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-030 — Remove placeholder text

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No lorem ipsum or test copy remains

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** No lorem ipsum or test copy remains

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-031 — Remove fake statistics

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** All displayed metrics are approved

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** All displayed metrics are approved

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-032 — Remove sample testimonials

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No invented testimonials remain

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** No invented testimonials remain

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-033 — Replace broken public images

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Images render or show an intentional placeholder

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Images render or show an intentional placeholder

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-034 — Remove fake links

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No dummy link remains

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** No dummy link remains

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-035 — Hide unfinished navigation items

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No unfinished public route is advertised

**QA procedure**
1. Check the user-facing navigation/state for the specified persona (normally guest or Free member).
2. Call the corresponding direct route/API with the same synthetic persona; UI hiding must not be the only control.
3. Repeat with the authorized persona only when the approved scope says the feature should be available to that role.
4. Confirm denied requests do not create records, provider calls, charges or side effects; capture status/result and relevant logs.

**Acceptance criteria:** No unfinished public route is advertised

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-036 — Invalidate relevant caches

- **Work type:** Ops  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Old test content is no longer served

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Old test content is no longer served

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-037 — Update sitemap

- **Work type:** Ops  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Removed or private URLs are excluded

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Removed or private URLs are excluded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-038 — Verify cleaned public catalog

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No test course is visible

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** No test course is visible

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-039 — Verify cleaned public feed

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No approved-for-removal post remains

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** No approved-for-removal post remains

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### CLN-040 — Verify old dummy direct URLs

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Nazrul  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Removed resources no longer resolve publicly

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Removed resources no longer resolve publicly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
