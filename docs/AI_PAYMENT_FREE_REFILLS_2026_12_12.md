# Temporary payment-free AI refills

This patch is based on Archive 7.zip. It changes only AI credit refill handling and subscription-cycle issuance safety.

## Activation

Set these server-side environment values in the existing .env (do not append duplicate definitions):

```
PM_AI_ENABLED=true
PM_AI_PAYMENT_FREE_REFILLS=true
PM_AI_PAYMENT_FREE_REFILLS_DAILY_LIMIT=1
```

The temporary mode is off by default. The daily redemption limit is configurable per member, across all packages, resetting at midnight Asia/Dhaka. Set it to zero to pause new grants. Keep this mode enabled only where intentional no-payment credits should be issued. Credits can incur real provider expenses. To restore normal gateway checkout, set PM_AI_PAYMENT_FREE_REFILLS=false and configure the existing payment gateway/purchases switches. The normal payment endpoint and independently verified callback flow are unchanged. No fake payment orders, provider callbacks or paid membership activations are created by a complimentary refill.

Module access still controls whether each plan can refill. Before the first published matrix, the approved baseline refill permission is used. Published settings always override the baseline. Package amounts and validity come from the active BDT package record, not the browser. The new POST route shares existing auth, verification, onboarding, CSRF and throttle controls. Grants use the existing transactional credit ledger under a per-member lock. The client UUID is idempotent for the same pack and selected method; different packs or methods cannot reuse it. Historical no-payment grants remain replayable for the same pack. No database migration is required.

## Simulated payment checkout

Both bKash and SSLCommerz are visible and selectable in temporary mode, even if their live adapters are not configured. The configured BDT price is shown, with a clear notice that no money is collected. Continue to payment submits the chosen provider and package to the existing temporary refill endpoint. The backend checks eligibility, package availability, request UUID and daily cap; it records the selected method and server-side price in the existing grant reference, returns payment_status=simulated_paid, and credits the central wallet without any gateway redirect or API call. Real payment orders and financial revenue are not fabricated. The normal live checkout branch remains unchanged. The simulation switch must be enabled on the server and cannot be activated by client input. The existing configurable daily limit applies across both methods. No changes to monthly grant scheduling.

## Monthly allocations

In AI Management > Plan credits & limits, ensure Automatic monthly allocation is enabled for both Plus and Pro and the configured allowance is positive. For complimentary subscriptions, enable Include complimentary members for the appropriate plans and retain the existing complimentary-access feature switch. The existing configuration controls are not overridden. PM_AI_SUBSCRIPTION_GRANTS_ENABLED=true is the fallback only when there is no explicit auto_issue setting in the current allowance policy.

Paid grants are issued once per monthly subscription cycle, capped at the term expiry. Complimentary grants use the existing Dhaka calendar month. A new monthly cycle grants the configured allowance; previous cycle credits expire, and valid refill grants retain their own expiry dates. Same-cycle allowance increases only top up the difference; spent credits are not restored. The existing scheduler runs both grant commands every 15 minutes; the existing on-demand member allowance sync also issues a due grant. The paid scheduler now rechecks the current subscription under the member lock immediately before issuing missing credits, avoiding a grant from a stale scan during payment reversal/renewal. No new job or schedule is introduced.

After updating .env, run php artisan optimize:clear, rebuild assets and restart queue workers. Run php artisan schedule:list to verify the scheduler, and ensure exactly one scheduler mechanism is running (e.g. cron calling schedule:run every minute). Run php artisan ai:grant-cycles and, where eligible, php artisan ai:grant-complimentary to issue due grants immediately. These commands affect eligible members, so use a test database to verify before invoking in production. They are idempotent. Do not enable automatic grants for ineligible/expired memberships.

## Verification

PHP syntax checked for all eight changed/new PHP files. TypeScript transpile syntax checked for all three changed TSX files. Four Node source regression checks passed, including simulated payment method selection. Added Laravel feature tests for authorization, disabled mode, idempotency, daily cap, expiry, additive balance, and both paid plan monthly renewals. Laravel integration tests cannot boot because vendor/autoload.php is missing in the supplied archive; node_modules is also absent. Full Laravel and browser/build verification remain pending. No production changes have been applied.
