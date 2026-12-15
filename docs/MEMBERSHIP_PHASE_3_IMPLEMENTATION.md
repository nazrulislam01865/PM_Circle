# Membership Phase 3 — centralized administration

Scope: Phase 3 (page 8 of the approved implementation specification), including the access-publication history on pages 4 and 11. Source baseline: Archive 3(3).zip, which contains Phase 1, Phase 2 and the Phase 2 regression fixes. No payment adapter, automatic billing, proration, plan transition allowance policy or new wallet is introduced.

## Administration

| Destination | Existing or new URL | Permission |
|---|---|---|
| Overview | `/admin/membership-overview` | `membership.view`; financial metrics additionally require `billing_payments.view` |
| Plans & pricing | `/admin/membership-validity?view=plans` | existing `membership.view` / `membership.manage` |
| Module access | `/admin/module-access` | existing `member_access.view` / `member_access.manage` |
| Member memberships | `/admin/membership-validity?view=members` | existing `membership.view` / `membership.assign` |
| Payments & orders | `/admin/membership-payments` | new `billing_payments.view` (read-only) |
| Settings | `/admin/membership-settings` | new `membership_settings.view` / `membership_settings.manage` |

Existing `/admin/membership-validity` and all existing mutation endpoints remain available. No staff role is automatically granted new permissions. Unrestricted administrators have the existing unrestricted access; delegated roles must be explicitly granted new permissions. Plan availability and signup visibility are distinct; Free remains available. Price versions, current subscriptions and existing complimentary terms are retained. Central AI allowance values are read-only here; the AI Management service remains the authority.

Membership directory searches name/email/ID with plan, source and expiry filters. A stable name/id continuation returns 20 rows and uses 1 lookahead row, with no per-row membership query or full count. The selected member has the effective plan and raw complimentary record separately, the existing lifecycle controls, confirmation, estimated dates and stale-revision protection. The overview uses a set-based aggregate with paid-term precedence; all non-admin accounts are counted once (not a count of active logins). Revenue is the lifetime sum of fulfilled BDT orders with verified_at and without a reversal, including membership and AI credit orders; review items and simulations are not included. Payments are read-only, 25 per cursor page. No gateway secrets, encrypted checkout URL or provider payload is returned. Existing verification and reconciliation pipeline is untouched.

Settings store the four operational switches in the existing singleton policy row, with a separate optimistic revision. Null settings fall back to existing deployment configuration. Saving overrides these normal configuration defaults; `PMC_COMPLIMENTARY_ACCESS_SUSPENDED` is still a hard deployment-level emergency override. Disabling new signup or switching does not cancel existing grants. Existing admin grant and self-service checks are revalidated under a shared policy-row lock before the existing user lock. Settings changes are logged after commit. The notification switch gates the existing activation, allowance and expiry notification paths; no duplicate scheduling system is introduced. The existing expiry scheduler runs as before and checks the current switch when invoked.

## Access publication

Save draft -> inspect differences -> publish explicitly. Draft does not change the live policy. Publication checks both the existing policy revision and central allowance revision and writes the snapshot in the same transaction. Restore loads a historical policy into the editor; publishing creates a new revision, never overwrites an old one. Up to 20 snapshots are returned. The migration captures the current published snapshot, if any, as an observed baseline (not a fabricated original publication time/author). The initial preview uses baseline definitions, not a reconstructed legacy policy; administrators must review before first publication. Stable option IDs are used in immutable history; the existing live positional API and runtime behavior remain compatible. Future option reorder/removal requires an explicit compatibility migration. Incompatible old snapshots are not restorable. Current AI allowances override historical token amounts on restore and publication. No policy is automatically published during migration.

## Member Plan & Usage

Actual catalog display name, effective source and dates, scheduled next prepaid term, next cycle boundary (subject to approved AI policy), existing shared ledger totals, separate purchased/promotional remaining credits, usage, and feature access. Member history and order summaries are optional Inertia props loaded only on request, 20 records each, owner scoped. Administrative reasons and internal payment data are not exposed. The member comparison and eligible refill actions are preserved. No newly enabled paid checkout or downloadable tax invoice; commercial checkout, gateway reconciliation actions and receipts belong to the commercial phase. Marketing benefits remain editable text; module access is the authoritative permission source.

## Performance and security

- Preserve request-scoped CurrentMemberPlan/ModuleAccess behavior and the existing fresh checks for transactional/queued work. No additional ordinary entitlement lookup or persistent authorization cache.
- One set-based overview membership aggregate; one payment aggregate when authorized; bounded directory and payment queries. No N+1 resolution of member rows.
- Selected member history and member-side history loaded only where requested. Shared credit totals and source breakdown use the same grant aggregate; no extra per-credit lookup.
- Inertia partial refreshes evaluate only requested data groups, sharing one effective plan and credit summary within the response. Initial Plan & Usage now needs catalog name and scheduled-term reads to render the new details. Operational settings reads are scoped to the relevant admin/signup/switch/notification operations; sensitive writes recheck settings under lock.
- Retain current indexes; query count and latency must be measured in representative PostgreSQL staging. No claim about production throughput.

## Database and deployment

Additive migration `2026_12_15_000002_add_membership_administration.php`: `membership_module_access.operational_settings`, `settings_revision`, new `membership_access_revisions` (unique revision, JSONB snapshot, nullable actor FK, source and timestamp). No current price, membership, wallet or grant balances are rewritten. Run migration before using updated application code. Back up and verify restoration before production. Do not roll back by dropping the history table after real publications; retain audit history and review settings compatibility before reverting code. No new dependencies. Existing payment providers remain unchanged.

Prefer the patch over replacing the entire working tree. The full source ZIP excludes generated builds, runtime caches, sessions, logs, and devtools captures; rebuild locally. Keep the local .env, dependencies and user data. Cache directory placeholders are included to prevent Laravel PackageManifest errors.

```bash
mkdir -p bootstrap/cache storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs
php artisan optimize:clear
php artisan migrate
php artisan test --filter='MembershipAdministrationTest|MembershipLifecycleTest|MembershipFoundationTest|MembershipResolverQueryTest|ModuleAccessTest|MembershipValidityTest|AiComplimentaryGrantTest|CentralPaymentTest|AiGatewayIntegrityTest|TemporaryMembershipRateLimitTest|AiPaymentFreeRefillTest|MemberWorkspaceTest|StaffAccessTest'
node --experimental-strip-types --test tests/Regression/membershipValidity.test.mjs tests/Regression/moduleAccessCatalog.test.mjs tests/Regression/paymentFreeRefill.test.mjs tests/Regression/notificationSourceContracts.test.mjs tests/Regression/consolidatedAiPlanConfiguration.test.mjs tests/Regression/membershipAdministration.test.mjs
npm run types:check
npm run build
php artisan optimize:clear
php artisan queue:restart
php artisan schedule:list
```

Run tests against an isolated test database, not production. Do not enable new commercial checkout. Perform a staging browser check of all six sections, delegated staff roles, settings conflict, draft/publish/restore, plan and credit display, history privacy, and pagination.

## Verification

- PHP lint: all 22 modified/new PHP files passed.
- TypeScript/TSX transpilation syntax checks: all 9 changed/new files, zero errors (not full type checking).
- Six focused Node suites: 23/23 passed. Existing static contracts were adjusted only for the moved settings authority and bounded directory read model.
- Laravel test execution blocked by missing `vendor/autoload.php` and required PHP DB drivers. Added `MembershipAdministrationTest` (directory/resolver parity, one aggregate, settings revision and role isolation, draft/history/restore, payment pagination/revenue).
- Full TypeScript check blocked by missing React/Inertia and other npm declarations. Build blocked by missing `vp` dependency. Browser/staging/PostgreSQL runtime checks not executed. Do not treat these tests or production readiness as verified until they pass locally.

The patch contains the changed source files, tests, migration, cache placeholders and this document only. Phase 4 is intentionally not implemented.
