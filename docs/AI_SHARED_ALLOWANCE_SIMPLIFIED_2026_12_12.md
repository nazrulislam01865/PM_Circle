# Simplified central AI allowances

Based on Archive 2(6).zip. This patch updates the plan credits tab, not the AI provider setup or unrelated membership UI.

## Admin workflow

- AI usage management > Plan credits & limits: three editable amounts, one Save changes action, one Cancel action. Free is a one-time starter grant; Plus/Pro are monthly allowances. Input range: 0–100,000 whole member credits. Existing scheduled changes and disabled automatic allocation are shown when applicable.
- AI operation charges & limits: collapsed, all registered operations including resume extraction; uses existing audited per-operation settings. A direct feature link can select any supported operation.
- Advanced settings: collapsed. One selected plan at a time for assistant safety limits, plus optional scheduling and complimentary allocation options for paid plans. Existing policies, overrides, global ceilings, provider budgets and credential settings are not reset.
- Module access continues to control membership eligibility; changes to credit allowances in either screen use the same central versioned policy rows. Credits do not grant access to a restricted module.

## Persistence and enforcement

- No migration required. The existing ai_plan_allowances table accepts the free code; monthly_credits stores the one-time amount for this code only. Existing paid-cycle issuance queries still explicitly select Plus/Pro. The Free grant uses the existing unique free_starter reference, never renews or tops up. Until the first Free policy is created, read the existing published matrix allowance (or 0 when none is published). The unpublished module matrix may still display its proposed Excel baseline until saved. New central policies override the historical matrix copy.
- PUT /admin/ai/allowances/plans requires the existing credit-management permission. All three amounts are validated, saved in one transaction under the existing version lock and audited. A revision over all three current policy IDs rejects stale saves. Unchanged amounts are skipped. Existing paid automatic/complimentary eligibility flags are preserved. Future scheduled policies are not canceled by immediate changes. Saving allowances does not publish feature permissions or mutate any wallets.
- All metered member operations continue to reserve and settle against the existing wallet. Positive charges are required for paid non-chat operations and extraction; shared assistant mode also requires positive chat charges. Legacy chat mode remains supported by the existing server switch, including local zero-charge tests. A missing/zero charge in a metered operation now fails before provider execution instead of silently becoming free. Configure a positive charge rather than silently inventing a price. Free Daily Challenge reviews and editorial AI are intentionally excluded from member billing. The existing credit unit is not a raw provider token count.
- Existing issued/purchased balances, cycle validity, refunds, payment/ownership checks and hard safeguards remain unchanged. Paid increases top up eligible cycles; decreases affect future allocations, and Free amount changes affect members who have not received a starter grant. No provider calls are made to save settings.

## Verification

- PHP lint: all 13 changed PHP files passed.
- TypeScript transpilation syntax: all 3 changed TSX files passed. CSS parsed successfully with PostCSS. These are not complete type/build or browser checks.
- `php tests/Regression/SharedAssistantAllowanceCheck.php`: 42 checks passed, including shared-wallet tariff rules and preserved legacy/free/editorial exceptions.
- Selected Node source regression tests: 33/38 passed. The same 5 named failures exist in the untouched archive: AI usage dashboard is authenticated/admin-only/read-only; new UI and CSS reuse approved admin shell/navigation; career operations versioned instructions/report settings; inline field suggestions; shared wallet reservation before provider request. These are source contract checks, not end-to-end tests. Three obsolete layout assertions were updated for the new single-editor layout; the remaining failures were not suppressed.
- Full Laravel suite could not start (vendor/autoload.php missing). Node dependencies absent; full types:check, build and browser verification not performed. New integration test covers authorized atomic save, invalid values, stale revisions, cross-screen readback, no implicit permission publication, and one-time starter grants. Run on a separate test database before deployment. This patch does not certify complete enforcement of the other 38 membership feature rules.

## Local installation

Apply this ZIP from the project root after backing up current changes. Then run `php artisan optimize:clear`, `npm run types:check`, `npm run build`, and `php artisan test --filter='AiUsageDashboardTest|ModuleAccessTest|AiGatewayIntegrityTest|CentralFeatureLimitsTest|AiComplimentaryGrantTest'` using a test database. Restart queue workers after deployment. No new migration or dependency.
