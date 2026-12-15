# Membership Phase 2 regression correction — 2026-12-15

Base: `Archive 2(4).zip`. User's Mac run completed the membership-events migration and reported 63 passing, 8 failing tests (611 assertions). Membership foundation, lifecycle, resolver query count and switching rate-limit suites passed in that run. These are pre-patch results, not results of the corrections below.

## Changes

| Reported failure | Correction |
| --- | --- |
| Complimentary grant test date type | Accept CarbonInterface in the test fixture; Laravel is configured for immutable dates. Do not change production date handling. |
| Ten mixed AI replies hit admission rate limit | Configure the test-specific limit of 10; other tests use a deterministic six. Add a test for denial of a fresh request at the limit, idempotent retry and unchanged reservation count. No runtime throttle changes. |
| Delayed refill after paid term expiry | Test both approved baseline Free refill permission (fulfill verified purchase) and an explicitly published denial (review/refund without grant). Both cases verify refund handling. No settlement rules changed. |
| Catalog appears enabled without real gateway | Explicitly disable payment-free simulation in the real-payment test class; the simulation is a separate intentionally configured mode. |
| Signup retry redirects to completion; switching test redirects before authorization | Synchronize the authenticated user's onboarding step from the already locked, successfully updated row after the transaction returns. No refresh query, additional write or permission bypass. |
| Disabled price serializes as integer zero | Normalize the shared catalog's active field to a PHP boolean after the existing bounded SQL query. Latest-price version selection remains unchanged. |
| Access publication lacks allowance revision | Provide the required current allowance revision in the test; keep stale-write rejection intact. |

The signup test also contained a later, previously unreached obsolete PMP redirect assertion. The current member navigation contract is entry -> member workspace -> 403 FeatureLocked with sample access for Free. Test this and direct API denial rather than expecting a redirect to public marketing. No exam code changed.

## Files

Runtime: `app/Domain/Billing/Actions/SetTemporaryMembership.php`, `app/Domain/Billing/Queries/MembershipCatalog.php`.
Tests: `tests/Feature/AI/AiComplimentaryGrantTest.php`, `tests/Feature/AI/AiGatewayIntegrityTest.php`, `tests/Feature/Billing/CentralPaymentTest.php`, `tests/Feature/Billing/MembershipValidityTest.php`.

No schema, migration, wallet, payment, rate-limit, frontend or dependency changes. No additional SQL statements in the changed application paths. The new test-specific configuration values do not change .env or production settings. The existing credit and membership policies remain intact.

## Verification

- PHP 8.4 syntax: all six modified PHP files passed.
- Node 22.16: 19/19 targeted source regression tests passed with `--experimental-strip-types` (needed for the TypeScript catalog import on that Node version).
- Full Laravel runtime test attempted: blocked by missing vendor/autoload.php. This environment also lacks PDO SQLite and Composer. Re-run locally; do not assume all tests pass after the patch.
- No live database or production load test performed. No frontend files changed.

## Apply

Prefer the small overlay ZIP if applying to the exact supplied archive version. Preserve `.env`, installed dependencies, storage and live database. The full source ZIP excludes macOS metadata and generated bootstrap cache/session/view/devtools/log files; do not delete corresponding live directories or files. No new migration is required; the user already applied the Phase 2 migration.

```sh
php artisan optimize:clear
php artisan test --filter='MembershipLifecycleTest|MembershipValidityTest|MembershipFoundationTest|MembershipResolverQueryTest|AiComplimentaryGrantTest|CentralPaymentTest|AiGatewayIntegrityTest|TemporaryMembershipRateLimitTest|ModuleAccessTest|AiPaymentFreeRefillTest'
node --experimental-strip-types --test tests/Regression/membershipValidity.test.mjs tests/Regression/moduleAccessCatalog.test.mjs tests/Regression/paymentFreeRefill.test.mjs tests/Regression/notificationSourceContracts.test.mjs tests/Regression/consolidatedAiPlanConfiguration.test.mjs
```

Use the existing isolated SQLite test configuration; do not run RefreshDatabase tests against production. Keep Phase 3 on hold until runtime checks pass.
