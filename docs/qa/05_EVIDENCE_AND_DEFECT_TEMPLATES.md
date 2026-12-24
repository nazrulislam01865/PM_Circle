# QA evidence and defect templates

## 1. Task execution record

```markdown
### [TASK-ID] — [Exact tracker task]
- Module:
- Owner (from tracker):
- Priority / Phase:
- Environment:
- App commit / deployed build:
- Test persona(s):
- Test data IDs (synthetic only):
- Preconditions:
- Command / route / action:
- Expected result (copy exact tracker acceptance):
- Actual result:
- Status: Not Run | Pass | Fail | Blocked | Deferred | N/A approved
- Evidence path/link:
- Defect ID (if any):
- Executed by / timestamp / timezone:
- Notes / limitations:
```

## 2. Defect record

```markdown
### [BUG-ID] — [Concise defect title]
- Related task ID(s):
- Module:
- Severity: Critical | High | Medium | Low
- Environment / commit:
- Synthetic persona and test data IDs:
- Preconditions:
- Reproduction steps:
- Expected behavior:
- Actual behavior:
- Impact / privacy / security / data-integrity implications:
- Root-cause evidence (file + symbol/line/test):
- Proposed smallest fix:
- Regression tests required:
- Owner:
- Status: Open | Triaged | Fix authorized | Fixed | Retest passed | Closed
- Evidence:
```

## 3. N/A approval record

```markdown
- Task ID:
- Why truly inapplicable:
- Evidence proving inapplicability:
- Risk if omitted:
- Approver:
- Approval reference/date/time:
- Status: N/A approved
```

Do not use N/A merely because a feature is disabled, difficult to test, or not yet implemented. Use Blocked/Deferred when applicable.

## 4. Go/no-go evidence summary

```markdown
# PMwaypoint Free Launch QA — Decision Pack
- Candidate commit/build:
- Staging verification date:
- Test environment:
- P0 phase-1 total / Pass / Fail / Blocked / Deferred / approved N/A:
- Phase-1 blockers and severity:
- Backup artifact and restore proof:
- Cleanup ID list and approval record:
- Security review evidence:
- Authentication/core/Free entitlement evidence:
- Community/profile/Newsroom/Daily Challenge evidence:
- Disabled routes/features evidence (AI Interview, AI Resume, Courses AI, PMP, checkout):
- Test commands and results:
- Known limitations:
- Rollback procedure:
- Feature-disable/kill-switch procedure:
- Open decisions:
- QA recommendation (not the approval):
- Final decision owner: Aminul
- Decision: Pending | Go | No-Go
- Decision timestamp and reference:
```

## 5. Evidence quality rules

- Every Pass links to repeatable evidence and the tested build/commit.
- Evidence must show the specific acceptance outcome, not just that a page loaded.
- Access-control tasks need the persona and direct route/API result.
- Data operations need before/after counts and exact IDs, plus backup/restore evidence.
- Concurrency tasks need controlled parallel execution evidence and a database engine with valid locking semantics.
- Time-zone tasks need the timestamp, timezone and local date boundary used.
- Payment/AI integration checks need provider-fake/sandbox trace IDs and proof that no live charge/unsolicited provider call occurred.
- Sanitize logs/screenshots. Never include secrets or real private member data.
