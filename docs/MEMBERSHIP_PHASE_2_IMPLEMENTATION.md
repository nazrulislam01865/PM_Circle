# Membership Phase 2: lifecycle and credit reconciliation

Baseline: Archive(8).zip. Scope: pages 6–7 of the membership implementation specification. Phase 1 resolver and access policy remain in place.

## Changes

- MembershipLifecycle uses the existing member lock and transaction, persists append-only before/after events, increments complimentary term revision and invalidates the request-scoped membership resolver. Admin writes require an expected revision and reason. Existing signup and self-switch paths use the same lifecycle action.
- MembershipValidityController and its existing React page support searching all non-admin members, granting an active catalog plan, adjusting/renewing/restarting or revoking complimentary access, and viewing the latest 20 history entries. Existing staff permissions apply. Paid terms are not changed by complimentary actions.
- AiCreditService reconciles live current-cycle complimentary grants to the earlier of the Dhaka month end and the new term end. Revocation/shortening expires eligible available balance through the ledger; outstanding reservations remain settleable. Expired grants are not resurrected, and purchased balances are not modified. Paid reversal now caps affected subscription grant expiry, preventing later reservation releases from restoring revoked credits.
- AiMemberAllowance calls only the applicable allowance issuer. AiComplimentaryGrantService skips fully funded cycles in its candidate query before taking per-user locks, and rechecks under lock. Paid and complimentary cycle issuance remains in the existing lazy/scheduled synchronization paths.
- Verified paid settlement and reversal append lifecycle records, with existing payment verification, scheduled term precedence and reconciliation unchanged.
- MembershipNotices reuses ActivityNotifier, user preferences, notification deduplication and email queue. The membership:notify command runs daily at 09:00 Asia/Dhaka, scans relevant date windows in bounded batches and emits 7/3/1-day reminders and expiry notices. Activation/change/credit notices use the existing notification pipeline after commit. PMC_MEMBERSHIP_NOTIFICATIONS_ENABLED controls these notices (default true).

## Data and policy

Migration 2026_12_15_000001_create_membership_events adds complimentary revision (default zero) and indexed membership_events with a unique event key. No historical events are fabricated: first subsequent mutation records before/after state; date-based natural expiry is not a separate write. Existing prices, grants, terms and wallet balances are not rewritten by migration. Account deletion follows existing cascade behavior. Keep history on rollback; do not drop this migration in production.

Preserved business decisions: paid terms use anniversary credit cycles; complimentary terms use Dhaka calendar months; paid upgrades remain scheduled after the current term. Existing previously issued allocations may coexist when switching between complimentary and paid access. A cross-source allowance cap/top-up policy, restoring expired grants, immediate paid proration, checkout date preview and production payment integration remain approval-dependent. Existing insufficient-credit alerts are retained; no new proactive low-credit threshold introduced. No extra membership menus or persistent membership cache.

## Verification and performance

17 changed/new PHP files passed PHP syntax checks. 19 targeted Node regression tests passed. Four assertions in membershipSwitchRateLimit and centralAiAllocationAndSafety also fail in the unchanged input archive (route/source pattern and old labels/settings), and were not altered. MembershipValidity TSX syntax transpilation passed. Full Laravel feature tests could not start without vendor/autoload.php; frontend type check and build are blocked by missing Node dependencies. No production database, real payment gateway, browser or load test was run.

Added MembershipLifecycleTest and extended MembershipValidityTest and AiComplimentaryGrantTest, including stale revisions, role checks, grant/extension/revoke, credit expiry/reservations, history, notification deduplication and fully funded scheduler query checks. Expected query improvements: retain Phase 1 request memoization; one applicable allowance issuer; skip completed complimentary cycles without per-member lock/query; one wallet lock/update for affected reversal grants. Additional history writes occur only on changes; indexed history reads only on selected admin detail. Actual SQL counts and throughput require runtime testing.

## Staging and release

1. Back up PostgreSQL and verify restore; rehearse additive migration with sanitized data. Do not use migrate:fresh on an existing database.
2. Install locked project dependencies using the existing project deployment workflow; apply migration before enabling updated writers.
3. Run `php artisan test --filter='MembershipLifecycleTest|MembershipValidityTest|MembershipFoundationTest|MembershipResolverQueryTest|AiComplimentaryGrantTest|CentralPaymentTest|AiGatewayIntegrityTest|TemporaryMembershipRateLimitTest'`, then full suite against an isolated test database.
4. Run `node --test tests/Regression/membershipValidity.test.mjs tests/Regression/moduleAccessCatalog.test.mjs tests/Regression/paymentFreeRefill.test.mjs tests/Regression/notificationSourceContracts.test.mjs tests/Regression/consolidatedAiPlanConfiguration.test.mjs`, `npm run types:check`, `npm run build`.
5. Verify Free/Plus/Pro permissions, paid precedence, stale-admin conflicts, reservation settlement after revoke, repeat scheduler runs, and query counts. Verify current scheduler and email queue are operational; `php artisan schedule:list` should show membership:notify. Refresh application caches and restart workers through established deployment process.
6. Roll back compatible application code only after assessing any new lifecycle/ledger writes; preserve migration and audit records. Do not replay payment events or restore a stale database over new financial activity.
