# Replacement-archive regression comparison

Compared Archive 2(8).zip (SHA-256: 217548e1877ba4a66b9899a7fa6d232de1405d921c9c8f390596fad79fe8ae49) with the merged release using isolated local fixtures. Both sides used the same dependency locks, safe runtime directories, PHP 8.4, in-memory SQLite, array mail/cache/session, simulated providers, and the same framework default test configuration. No credentials, paid provider call or production database were required.

## Full project result

- PHPUnit input: 1,136 passed, 42 failed tests, 4 errors, 6 skipped / 1,188 tests (24,903 assertions).
- PHPUnit updated: 1,154 passed, 42 failed tests, 4 errors, 6 skipped / 1,206 tests (25,400 assertions).
- JS input: 1,199 passed, 407 failed / 1,606 tests.
- JS updated: 1,199 passed, 407 failed / 1,606 tests.

**PHPUnit:** 0 newly failing identities, 0 resolved, 19 added, 1 removed.

**Node:** 0 newly failing identities, 0 resolved, 0 added, 0 removed.

These are release-to-release comparisons, not a clean full-suite pass. The JS command includes every JavaScript regression file (including standalone static checks). The PHP comparison uses the standard Unit and Feature directories from phpunit.xml; skipped cases and unrelated inherited failures remain outside this sign-off.
