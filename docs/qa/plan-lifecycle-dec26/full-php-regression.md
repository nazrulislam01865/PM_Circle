# Final full Laravel regression comparison

The final complete source and compiled client manifest were tested in the same Laravel PHPUnit environment as the preceding verified release: isolated SQLite in memory, commercial scope selected by the existing phpunit configuration, array mail/cache/session, synchronous test queues and synthetic account data. The manifest SHA-256 was identical before and after the suite. The native PostgreSQL migration, entitlement and browser checks are reported separately. Nothing was deployed to production.

| Run | Executed | Passed | Assertion failures | Errors | Skipped | Assertions | Duration |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Preceding verified release | 1,151 | 1,098 | 43 | 4 | 6 | 24,202 | 212.295 s |
| Final candidate | 1,176 | 1,124 | 42 | 4 | 6 | 24,727 | 171.030 s |

**Comparison outcome: no new failing test or error. One inherited membership policy test now passes.** The 46 remaining failed/error identities are present in the preceding release. Of those, 44 have identical assertion or error messages after removing differing local workspace path prefixes. The other two are identical after replacing generated random UUID values in the same PMP test assertion messages. The comparison JSON lists all inherited identifiers, with no raw stack traces or local filesystem paths.

An intermediate full suite detected one real SQL-query regression in the complimentary grant scan: a separate dynamic catalog lookup caused three queries where the existing regression permits two. The catalog-recognition predicate was moved into the actual allowance query, retaining valid and retired plan identities and denying draft/unknown identities. The unchanged exact two-query test passed in the final full suite; its assertion was not relaxed. A separate targeted run passed all 16 tests (133 assertions).

The two static membership source-shape tests were updated to reflect the scheduled-term-aware resolver without changing behavioral requirements. Both assert active-only ordinary reads, a single union query, one time reference, paid precedence and the earliest future start/expiry cache boundary. Their focused JavaScript suite passed 10/10. Actual dates and query counts are independently validated by Laravel tests.

This comparison establishes no new PHP regression in the final release, not a blanket claim that every historical platform test or live configuration passed. The existing failures, errors and skips remain visible for later repair or environment verification.
