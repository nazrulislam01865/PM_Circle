# Module access: shared membership catalog and validity tabs

Base: Archive 3(3).zip. The separate AI credential patch is unrelated and has not been applied or overwritten.

- Both admin pages use MembershipCatalog for the current plan names and latest version of each duration, including disabled terms for management. The Module access summary also reads the Free catalog price. It shows the shortest enabled duration's total price (not a fabricated monthly rate) and the configured enabled durations, or an unavailable/hidden/inactive state. The token values still come from the existing module-access matrix, not the price catalog. Matrix column indices remain Free, Plus, Pro even if the display names change.
- Signup durations uses Plus/Pro tabs, including inactive or hidden plans for administration. Tabs are disabled while a duration editor is open, and selection does not trigger a request. Module access filters use the same shared admin tab presentation. No global layout or design token changes.
- Latest version filtering is also applied to the signup catalog, complimentary selection and new paid checkout. A disabled latest version cannot resurrect an obsolete active price. Existing payment-order idempotency and subscription references remain unchanged. Hiding a signup card is not subscription cancellation.
- CurrentMemberPlan still applies its existing complimentary grant precedence and legacy undated grant policy. Paid subscriptions and dated complimentary grants require starts_at <= now < ends_at. Paid term ties are resolved deterministically using subscription ID, matching AI cycle selection. Price updates/disabled signup durations do not shorten previously issued terms. At expiry, existing resolver selects another valid term or Free.
- No new migration, dependency or AI provider call. Module access adds one bounded plan metadata query; both catalogs are loaded once per page visit, with no per-card queries. The existing Module access matrix publish/validation/revision flow is unchanged.

Verification: 9 Node regression checks passed (including three new catalog checks). PHP lint passed for nine PHP files; TypeScript transpilation syntax passed for six files; CSS parsing passed. Full Laravel tests, full TypeScript check and Vite build cannot run because vendor and node_modules are absent. Two new Laravel integration cases are included, but not executed. Full visual verification and independent enforcement of all 38 existing features are outside the verified scope of this patch. AI allowance configuration remains as in the supplied archive.

Run locally with dependencies installed and a separate test DB:

    php artisan optimize:clear
    php artisan test --filter='MembershipValidityTest|ModuleAccessTest'
    node --experimental-strip-types --test tests/Regression/membershipValidity.test.mjs tests/Regression/moduleAccessCatalog.test.mjs
    npm run types:check
    npm run build

