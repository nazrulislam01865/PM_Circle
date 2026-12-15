# Membership Phase 5A - targeted security and query optimization

Baseline: user-supplied Archive 4.zip, including Phase 3 regression corrections. Commercial payment Phase 4 is postponed. This package is an implementation candidate, not a completed production release gate. No live connection or production data changes were made.

## Scope and changes

| Area | Implementation |
| --- | --- |
| CurrentMemberPlan | Single indexed candidate lookup (UNION ALL, priority first, then expiry and ID). The two branches share one UTC instant. Paid terms still precede valid complimentary terms; disabled historical price versions remain valid. Primary database read, existing request-scoped memoization and transaction bypass preserved. |
| ModuleAccess | Read published policy from primary database, preserve scoped policy reuse and invalidation. No change to the 38 commercial criteria or baseline permissions. |
| AiCreditService | For an existing wallet, take the row lock without an insert attempt. For a new wallet, use unique-key insert-or-ignore and then lock as before. Cycle issuance reuses its existing wallet lock and validated grant writer, avoiding a second lock and nested grant transaction. Ledger events, validation, expiry and idempotency retained. |
| AiGateway | Reuse existing locked member lookup to verify active non-admin and email policy; recheck effective plan, published rules and complimentary AI allowance eligibility before reservation. |
| AiExecutionService | Reuse the existing user lookup, on primary, to reject suspended/non-member/verification-ineligible queued work before provider execution. Existing failure settlement releases eligible holds. No attempt to cancel work already sent to a provider. |
| AiDirectUsage | Use existing locked member lookup instead of lock plus separate model read. Recheck plan, published resume policy and complimentary AI eligibility before direct member extraction. Staff/provider diagnostics without a member ID unchanged. |
| AiMemberAllowance | Before first Free starter issuance, recheck current account and effective plan under the existing member lock. No additional query for already-issued starter grants. |
| AiComplimentaryGrantService | Use shared active paid-term predicate in candidate scan and locked eligibility check. A legacy Free subscription cannot incorrectly suppress a valid complimentary allowance. Valid paid Plus/Pro terms still take precedence. |

No new migration, index, dependency, queue, persistent entitlement cache, provider adapter, new membership tier or financial policy. No frontend source changes. Do not change existing prices, balances, access matrix, scheduled paid terms, allowance cycle definitions or promotion/credit transition policy. Existing scope and lock ordering remain; concurrency tests on PostgreSQL are still required. No payment integration or enablement. Existing payment providers remain UnconfiguredGateway. Keep real checkout unavailable until Phase 4 plus 5B.

## Query comparison (specific paths, not whole pages)

| Path | Before | After |
| --- | ---: | ---: |
| First Free/complimentary resolution (complimentary access honoured) | 2 | 1 |
| First paid resolution | 1 | 1 |
| Repeated valid nontransactional membership resolution | 0 additional | 0 additional |
| Existing wallet acquisition | 2 statements (insert attempt + lock read) | 1 lock read |
| Existing-wallet cycle issuance, wallet acquisition component | 4 statements across two acquisitions | 1 lock read |
| New wallet creation | 2 | 3 (initial miss, unique insert, lock read) |

The combined query still evaluates eligible branches; network round trips decrease, database CPU/latency improvement must be measured. Existing indexes: subscriptions(user_id,status,ends_at), temporary_memberships unique user_id, wallet unique user_id. No unmeasured index is added. Additional fresh checks on sensitive complimentary AI admissions and initial Free starter issuance are intentional, not ordinary entitlement reads. Phase 3 admin directory remains set-based; histories remain owner-scoped and on-demand.

## Verification

- All 31 focused Node source/logic regression tests passed, including 4 new hardening checks.
- Additional older `centralAiAllocationAndSafety.test.mjs`: 2 pass, 2 fail on both unchanged Archive 4 and updated source. Failures concern older AI allowance UI wording and career report context assertions, not the changed membership code. Left unchanged.
- Independent equivalent SQL check with Python's SQLite engine: 2,000 synthetic cases (1,000 members with complimentary access honoured and 1,000 with suspension), all old/new row results matched. With access honoured, 1,884 prior SQL statements versus 1,000 combined SQL statements in that synthetic distribution. With suspension, 1,000 versus 1,000. This tests SQL semantics, not generated Laravel SQL, PostgreSQL plans, real transaction races or HTTP throughput.
- Added or extended Laravel feature tests for query budgets, 38 x 3 policy resolution, paid/complimentary precedence, disabled historical prices, expiry, starter grants, account suspension, direct AI entitlement, cycle grant idempotency and lock counts. Corrected an older PMP redirect expectation to the existing protected 403 page and a Free extraction fixture to explicitly deny Free then use a valid paid term. These feature tests are unexecuted in this environment.
- Actual Laravel runtime execution blocked by missing vendor/autoload.php; no Composer or PostgreSQL/SQLite PHP drivers available, dependency download DNS failed. TypeScript/build/browser checks not executed; no frontend changes. PostgreSQL EXPLAIN/load/migration rehearsal not executed. No guaranteed throughput claims.

## Remaining access verification and release gates

The Phase 1 traceability inventory (`docs/MEMBERSHIP_PHASE_1_IMPLEMENTATION.md`) covers all 38 keys. New tests cover every key's published value for each plan; this is not equivalent to proving every endpoint and UI control. Run existing domain suites and manually verify direct URLs, mutation routes, policy publication, ownership, and historical access for each criterion. Keep account privacy/onboarding essential controls and legacy standalone scenario mapping unchanged until product approval; do not infer new commercial permissions. Cross-provider payment work and paid/complimentary double-allocation policy remain deferred. Do not mark Phase 5A release-verified until runtime, browser, PostgreSQL concurrency and load gates pass.

## Local validation (isolated test DB)

Apply patch to the dependency-installed Archive 4 checkout. No new migrations or frontend changes in this package.

```sh
mkdir -p bootstrap/cache storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs
php artisan optimize:clear
php artisan test --filter='MembershipHardeningTest|MembershipResolverQueryTest|MembershipAdministrationTest|MembershipFoundationTest|MembershipLifecycleTest|MembershipValidityTest|PlanAccessCriteriaTest|ModuleAccessTest|StaffAccessTest|MemberWorkspaceTest|AiComplimentaryGrantTest|AiGatewayIntegrityTest|AiWorkspaceCompletionTest|AiPaymentFreeRefillTest|CentralPaymentTest|TemporaryMembershipRateLimitTest'
node --experimental-strip-types --test tests/Regression/membershipValidity.test.mjs tests/Regression/moduleAccessCatalog.test.mjs tests/Regression/paymentFreeRefill.test.mjs tests/Regression/notificationSourceContracts.test.mjs tests/Regression/consolidatedAiPlanConfiguration.test.mjs tests/Regression/membershipAdministration.test.mjs tests/Regression/memberEntitlementNavigation.test.mjs tests/Regression/membershipHardening.test.mjs
php artisan test
```

Default phpunit.xml forces in-memory SQLite. For actual PostgreSQL tests use existing phpunit.phase12.xml only with the explicitly disposable local pmwaypoint_phase12_test database and restricted pmwaypoint_tester role. Verify database identity before any test that migrates or truncates. Never run the test suite against production.

### Read-only PostgreSQL resolver benchmark

Seed a representative synthetic dataset in the isolated local PostgreSQL test DB (mix Free, complimentary and paid/expired/scheduled terms). Use the existing phase3 guard. Set local test DB credentials securely via environment; do not put a production URL or password in commands. No writes or migrations are performed by the script. Sample size 1-1000.

```sh
APP_ENV=testing DB_CONNECTION=pgsql DB_DATABASE=pmwaypoint_phase12_test DB_USERNAME=pmwaypoint_tester DB_URL='' APP_CONFIG_CACHE=bootstrap/cache/config-membership-benchmark.php CACHE_STORE=array QUEUE_CONNECTION=sync MAIL_MAILER=array php scripts/membership/benchmark.php 1000
```

Script compares original and optimized resolver results, counts, p50/p95 CLI duration, and prints PostgreSQL EXPLAIN node/index names. Use a fresh uncached testing configuration. It is sequential, affected by warm caches, not a load test. Test representative HTTP routes separately on isolated staging with synthetic accounts and existing load tooling. Increase concurrent users gradually (10, 50, 100, 250, 500 only if resources permit); record p50/p95/p99, error rate, SQL count, CPU/RAM, connection pool and queue latency. No external paid AI calls or real checkout during load tests. Test simultaneous grant/revoke, duplicate issuance, reservation/settlement and fresh entitlement under actual PostgreSQL locks. Require no unauthorized access, duplicate grants, stale membership across requests or lost balances. Use measured baseline before considering further indexes or cache.

After local/staging verification and explicit release approval, deploy using established procedure, clear/rebuild caches as applicable and restart queue workers. Review existing pending migrations separately; this patch adds none. Rollback is code-only (restore changed files from Archive 4); do not roll back or delete historical membership/credit data. Never claim tests or deployment passed until actually verified.
