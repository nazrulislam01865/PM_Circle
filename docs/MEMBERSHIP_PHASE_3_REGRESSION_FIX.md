# Membership Phase 3 - targeted regression correction

Baseline: PMwaypoint_Membership_Phase3_Updated_Project.zip; user log dated 2026-12-15. Phase 2: 80 passed / 849 assertions. After Phase 3: migration successful, 95 passed and six failed / 1979 assertions; TypeScript check and production frontend build completed.

## Corrections

- Payment order cursor: qualify `orders.id` in the join and select the public response columns before pagination. The second page was failing at the Inertia assertion; the likely SQL cause is the unqualified cursor predicate on two joined `id` columns. The actual SQL exception was not included in the log. Keep the existing 25-row cursor, filters, read-only permission and private-field exclusion. No new query or index. Extend the existing feature test to assert status, exact page endpoints, previous/next navigation and the paid filter.
- Course workbook mapper: `$category` was reused by legacy and extended takeaway branches, including when-to-apply conversion, overwriting the course category before validation. Use `$takeawayCategory` for lesson values. This is an existing importer defect, reproduced directly before modification with `Agile & Scrum` mapping to `definition`. No validation weakening or new query. The contributor test now also asserts the imported category.
- Three member-workspace assertions: align with the existing protected PMP navigation (see docs/MEMBER_ENTITLEMENT_NAVIGATION_FIX_2026_12_12.md and PmpPersonalDashboardTest). Entry redirects to the member workspace; direct premium workspace access returns a 403 FeatureLocked screen with the permitted sample route. Continue checking unauthorized JSON endpoints. No changes to access middleware.
- Staff permission matrix: Phase 3 added two independent permission rows (payments and membership settings). Expect 21 rows, explicitly assert their grants, and retain exact-once coverage of all assignable permissions. No change to roles or permissions.

## Verification

- Six changed/new PHP test/application files passed PHP syntax checks.
- 27 focused Node regression tests passed (membership administration, validity, access catalog, payment-free refills, notifications, AI plan configuration and member navigation).
- Three standalone workbook category checks passed (legacy category, configured default, unassigned draft). Two extended takeaway checks were skipped because local PHP lacks mbstring. The existing mapper defect was reproduced before the fix.
- Full Laravel runtime tests blocked by missing vendor/autoload.php and database PHP drivers. No browser or production benchmark performed. The user's successful build preceded this patch; no frontend source is changed by this patch.
- No migration, environment changes, payment/provider policy change, credit change, additional query or dependencies. No changes to the unrelated Composer PSR-4 warning or frontend build warnings.

## Apply on existing Phase 3 installation

Extract changed-files ZIP into project root. Use isolated test DB; do not run migrations/reset production DB for this patch.

```sh
php artisan optimize:clear
php tests/Regression/course-workbook-category.php
php artisan test --filter='MembershipAdministrationTest|MemberWorkspaceTest|StaffAccessTest|PmpPersonalDashboardTest|CourseWorkbookImportTest|CourseBulkWorkflowTest|MembershipLifecycleTest|MembershipFoundationTest|MembershipResolverQueryTest|ModuleAccessTest|MembershipValidityTest|AiComplimentaryGrantTest|CentralPaymentTest|AiGatewayIntegrityTest|TemporaryMembershipRateLimitTest|AiPaymentFreeRefillTest'
```

Retain existing `vendor`, `node_modules` and local configuration. Complete local verification before production or Phase 4.
