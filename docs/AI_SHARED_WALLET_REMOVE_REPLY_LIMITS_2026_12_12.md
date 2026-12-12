# Central AI wallet: retire reply limits

Base: Archive(20261212-122322).zip. This patch replaces only changed files.

## Behaviour
- Removed daily, billing-cycle and conversation reply quotas and the separate PMP provider-token cycle quota from new request admission. Old policies and historical accounting are retained, and previously reserved quota holds are still reconciled by execution settlement.
- All metered member operations retain positive credit tariffs and share the existing wallet. The legacy unmetered assistant configuration and zero-charge local bootstrap are retired. The wallet unit remains a PMwaypoint credit; provider token reporting and existing fixed/usage-based tariffs are unchanged.
- Plan credits & limits displays the existing three-plan central allowance editor and a new three-plan shared concurrency editor. Existing operation pricing, provider budgets, rate limits, input/output bounds, request deduplication, and free Daily Challenge and private CV extraction safety limits remain.
- Shared concurrency counts queued, reserved, running and unresolved provider requests per member across modules. New admissions are serialized by the existing user row lock, and rejected admissions cannot reserve wallet credits or contact the provider. Existing same-conversation duplicate guards remain.
- Concurrency policies use the existing versioned policy table with feature_scope=all-member-ai. Before the first save, the stricter existing active PMP / Ask AI plan concurrency value is inherited (or the server ceiling when no policy exists). Explicit active member concurrency restrictions remain in effect until revoked. Zero concurrency pauses new requests. All values are bounded by PM_AI_HARD_CHAT_CONCURRENT.
- The admin's new PUT /admin/ai/concurrency/plans endpoint validates all three plans, checks revision, and audits changes. Old reply policy/override mutation endpoints return HTTP 410, with authentication and admin authorization preserved. No historical records are deleted. Existing per-member concurrency overrides can be revoked.
- Local/staging PMP setup requires explicit positive charges. Its concurrent-limit flag now configures shared Plus/Pro concurrency; obsolete daily/cycle/conversation/token flags are ignored with a warning. Do not use this CLI to change production policies.

## Deployment
Back up source and database, apply the patch in the project root, clear caches, rebuild assets, and restart queue workers. No new migration or dependency is required if the prior project migrations are already applied. Review concurrency values, existing overrides, and positive tariffs in staging before deployment. Do not delete any old AI policies or holds. Restart all workers on the new code.

## Verification
- PHP syntax: 19 changed PHP files passed.
- TypeScript transpilation/syntax: 5 changed TS/TSX files passed (not a full typecheck).
- Isolated SharedAssistantAllowanceCheck.php: 43 checks passed.
- Targeted Node source-contract regression tests: 19 passed. Updated assertions to reflect retired quota features and actual shared navigation.
- Full Laravel/database integration tests and full Vite build not executed: Composer/vendor and Node dependencies unavailable in the extracted archive. Added/updated integration tests; run in a separate test database. Visual browser verification not performed.

Suggested commands:
```
php artisan optimize:clear
npm run types:check
npm run build
php artisan test --filter='AiCentralConcurrencyTest|AiGatewayIntegrityTest|AiUsageDashboardTest|PmpLocalTestBootstrapTest|CentralFeatureLimitsTest|ModuleAccessTest'
php artisan queue:restart
```
