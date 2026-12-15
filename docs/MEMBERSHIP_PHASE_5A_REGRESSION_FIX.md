# Membership Phase 5A - archive recovery and regression alignment

## Input verification
Archive 5.zip was compared byte-for-byte with Archive 4.zip and the previously delivered Phase 5A patch. All 14 existing patch files matched Archive 4, and four new patch files were absent. The user's test output therefore did not exercise Phase 5A. All 18 previously delivered files have been merged onto Archive 5; no intervening changes to these paths were overwritten.

## Additional test corrections
- MemberWorkspaceTest: guest Scrum remains public/ComingSoon; entitled members receive account/FeatureLocked with unreleased=true, and Free members receive HTTP 403 with no Scrum sample. Production controller/middleware unchanged.
- StaffAccessTest: let the shared numeric throttle window expire using test time travel before the question import privilege test. Keep the 403 assertion and all production throttles intact.
- PmpPersonalDashboardTest: set a one-question mock size in the isolated test database, matching the fixture. Add a two-question requirement/one-question bank test that must return 409 and create no attempt. Keep all actual admin exam settings unchanged. The retired one-click legacy AI path must return 503 and make no provider calls or charges even when its legacy flags are enabled.
- AiGatewayIntegrityTest: add a current HTTP endpoint integration test for explicit consent, same request ID across retries, exactly one reservation and settlement, no legacy token allocation. The existing gateway tests remain.
- AiWorkspaceCompletionTest and PlanAccessCriteriaTest: the original Phase 5A patch already tests that a Free member with credits cannot extract a resume, establishes a verified Plus subscription for extraction settlement, and checks the protected Free PMP screen rather than the obsolete marketing redirect.

## Verification
Original user run: 102 passed, 4 failed (106 tests), without Phase 5A files. Earlier run: 108 passed, 6 failed (114 tests). The latter includes four PMP fixture failures. Source regression checks on the merged tree: 31 passed. Full Laravel runtime and PostgreSQL verification cannot run in this environment (no Composer vendor directory or PDO database driver). No claim of runtime success or load capacity is made.

## Deployment and testing
Apply the cumulative patch at the project root, not in a nested folder. No new migrations, production configuration changes or frontend rebuild required by this patch. Do not overwrite your .env. Confirm scripts/membership/benchmark.php and tests/Feature/Billing/MembershipHardeningTest.php exist. Clear configuration and run the targeted Laravel tests (include PmpPersonalDashboardTest). Use the default isolated in-memory SQLite PHPUnit configuration, or phpunit.phase12.xml with the existing isolated PostgreSQL database and test credentials. Use a supported Node runtime for the existing TypeScript-import regression suite, e.g. Node 22.18+ or a compatible newer LTS. The benchmark is read-only and requires the existing guarded local PostgreSQL test database with representative synthetic users; a dataset of only Free users will not validate paid and complimentary paths. Do not run destructive tests against production. Production deployment and Phase 5A release approval remain pending full runtime and concurrency verification. Payment integration remains deferred.
