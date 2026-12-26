# Allowance ledger at calendar reset

**Result:** 3/3 integration cases (63 assertions) passed independently. With the existing 5 allowance tests, 8/8 cases (148 assertions) passed. Raw combined runner output: `calendar-and-limits-php.json`.

**Setup:** isolated SQLite in memory, synthetic Free member, testing-only PMP settings, fake queue and provider, HTTP requests to the real admin allowance and member exam endpoints. No live model, email, payment or production account was used.

| One-response cap | Clock transition tested (Asia/Dhaka) | Outcome |
|---|---|---|
| Daily | December 22 to 23, 2026 | Old pending request settled once; one new response allowed. |
| Weekly | Sunday December 20 to Monday December 21, 2026 | Old pending request settled once; one new response allowed. |
| Monthly | December 31, 2026 to January 1, 2027 | Old pending request settled once; one new response allowed. |

In each case the admin set an Exam Simulator cap of one response and 5,000 output tokens. A Free member with published exam access initiated an explanation one second before local midnight. At midnight the full output allowance was available, both before and after the old job completed. Redelivering the worker job and repeating the old HTTP request did not debit the wallet again. The new period permitted a follow-up, and the next distinct request received HTTP 429. Two provider invocations (both fakes), two reservations, no outstanding credits reserved and exactly the configured 2 + 1 credits spent. The reset did not grant wallet credits. Grant counts were checked separately from the existing one-time starter balance.

**Rule checks:** A personal setting replaces the Free default only for the same scope. All, module and applicable feature caps each have to pass, including zero caps; they are not added together. A group setting alone does not disable a legacy operation-specific ceiling. Output ceilings also account for pending and unknown reservations. A feature entitlement cannot be granted by setting a generous allowance. Paid members are not subject to Free defaults; applicable personal limits still apply.

**Reproduce:** from the project root with its testing environment loaded:
```sh
php vendor/bin/phpunit --do-not-cache-result tests/Feature/AI/MemberAllowanceRolloverTest.php tests/Feature/AI/MemberPeriodAllowanceTest.php
```
This verifies logical admission and real settlement paths with deterministic dates, not production concurrency or provider behavior.
