# Shared AI credit cap simplification

Base: Archive 5.zip, December 2, 2026.

The paid member operations now expose only credits per request in the central operation editor. The optional per-operation daily request and USD budget caps no longer apply to the nine Plus/Pro catalog operations. The existing plan allowance and all credit/grant/ledger data remain intact. Global daily/monthly USD, credential budgets, editorial/free policies, private extraction daily limits, plan chat-count/cycle/conversation/concurrency limits, internal PMP token safeguards and throttling remain unchanged. This does not promise unlimited use.

The data-only migration `2026_12_02_000102_clear_paid_ai_feature_caps.php` clears the two stored optional caps only on the nine affected operations. It is idempotent. It does not drop tables or columns or reset balances. Back up the database before migration; former administrator-specific cap values cannot be recovered by rollback alone.

The gateway and budget service also ignore stale paid-operation caps. Legacy API submissions with nonempty values for these retired fields are rejected; null values remain accepted for compatibility. Nonmember settings remain supported. Existing cost buckets and allocations are still written/reconciled for reporting.

## Verification

Run `php artisan test --filter=CentralFeatureLimitsTest`, `php artisan test --filter=CourseAssistantConfigurationTest`, and `php artisan test --filter=ResumeAiWorkspaceIntegrationTest` after installing dependencies. The new tests check legacy cap cleanup and stale-cap admission. In the editing environment PHP lint and TSX transpilation succeeded; Laravel tests cannot run without vendor/autoload.php. Node source regressions `sharedAiCreditCaps` and `centralAiUsageInlineResume` passed. An unrelated `assistantSettingsUsability` source assertion fails in both the input and updated version.

## Deployment

Overlay changed files on the same Archive 5 source. Use the existing dependency lockfiles, rebuild assets (`npm run types:check`, `npm run build`), back up the database, then run `php artisan migrate --force`, refresh caches and restart queue workers using the project's usual deployment procedure. No additional environment variables or AI grant commands are needed.
