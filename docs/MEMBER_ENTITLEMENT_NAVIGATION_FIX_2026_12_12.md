# Member entitlement navigation and course catalog fix

Base: Archive 5(1).zip. Apply complete replacement files at the Laravel project root. No migrations or new dependencies.

## Changes
- Signed-in PMP entry routes no longer fall back to public marketing pages. Approved sample access has a separate member route; Scrum remains unreleased.
- Member navigation receives resolved membership flags and course tier permissions from the existing backend service. Locked controls open the shared dialog; protected page routes render a member access-denied view where applicable. API/media/write requests retain HTTP denial semantics.
- Member course catalog/detail navigation uses member context rather than the public URL. The Paid filter includes Plus, Pro and legacy paid courses. Restricted courses keep browsable outlines while enrollment/content access remains governed by the existing course access service.
- Selected sidebar, header, breadcrumbs, home shortcuts, achievement and profile assistant links use protected member destinations. Public guest navigation remains available.

## Verification
- PHP syntax: all 8 changed PHP files passed.
- Isolated TypeScript transpilation syntax checks passed; not a full type check.
- Four new Node entitlement-navigation tests passed.
- Selected broader source regression run before final course-link polish: 16/29 passed. The same 13 named failures occurred in the original archive (12/25 passed). These are not a clean regression suite.
- Laravel integration test attempted but blocked by missing vendor/autoload.php. No production frontend build, live DB test or visual browser verification; Node dependencies absent.
- PHPUnit exam regression expectations updated, not executed. All 38 independent feature routes are not fully audited by this patch.

## Install and validate on staging
```
php artisan optimize:clear
npm run types:check
npm run build
php artisan test --filter='PmpPersonalDashboardTest|ModuleAccessTest|MembershipValidityTest'
```
Verify Free, Plus, Pro and expired member accounts, direct URL denial, course filters, sample eligibility, and guest catalog behavior. Use separate test database. No changes to issued credits or subscription records.
