# Automatic AI credits for Plus and Pro members

## Scope

The paid `ai:grant-cycles` service continues to grant verified paid subscription cycles under its existing rules. The complimentary path now automatically grants monthly credits to **all eligible complimentary Plus and Pro members**, not an individually maintained member list. New eligible members are included on the next scheduled run. No payment is created. Tariffs, provider tokens, chat limits, the existing paid service and the manual adjustment limit of 500 credits are unchanged.

## Configuration and rollout

The administrator-approved `ai_plan_allowances` table is the source of credit amounts. The latest effective positive allowance for each plan is used for its first complimentary grant of the month. No per-member approval list or user IDs are required. The old `PM_AI_COMPLIMENTARY_CREDIT_MEMBERS` environment key is obsolete and ignored; remove it if present.

Existing production feature switches must allow AI and complimentary membership access. Preserve the current values of the rest of the production `.env`. The complimentary scheduler is active whenever these existing switches permit it:

```dotenv
PM_AI_ENABLED=true
PM_AI_ALLOW_DEMO_CREDIT_GRANTS=true
```

The existing complimentary membership switch must also permit the membership (`SetTemporaryMembership::enabled()`). This update deliberately enables monthly allocation for all eligible complimentary accounts when those switches are on, including self-service complimentary signups. Review plan allowances and budget before running the allocation in production. It does not enable complimentary signup or switching itself.

Only active, email-verified, non-admin members with an active complimentary Plus or Pro membership and a positive effective allowance qualify. Free, expired, future-dated, inactive, unverified, administrator and overlapping active paid-subscription accounts are excluded from complimentary allocation. No new grant is issued when the relevant policy or feature switches are missing or disabled. Paid members continue through the existing paid cycle service, which separately requires `PM_AI_SUBSCRIPTION_GRANTS_ENABLED=true` and applies its existing subscription-cycle eligibility rules.

After deploying the updated source using the established release procedure:

```bash
cd /var/www/pm-circle
sudo -u www-data php8.4 artisan config:cache
sudo -u www-data php8.4 artisan ai:grant-complimentary
sudo -u www-data php8.4 artisan schedule:list | grep grant
```

The command reports the number of new grants. An immediate rerun with unchanged eligibility returns zero. To process just one eligible member for diagnostics, use `ai:grant-complimentary --user=16`. The scheduler invokes the same service every 15 minutes. No migration, seeding or frontend rebuild is required specifically for this correction.

## Allocation behavior and performance

Candidates are filtered in the database against the existing membership predicate, eligibility, active paid terms and existing monthly grants. The scan uses bounded keyset batches of 250 and the unique grant index. Each new grant rechecks eligibility within a transaction, locks the user, and delegates to the existing transactional credit service. Concurrent scheduler and CLI runs cannot duplicate a complimentary monthly allocation. Existing grant, wallet, ledger and audit structures are reused.

The active allowance at first issuance is used, including for a first grant mid-month. Future-dated allowances are not used. Grants expire at the next Dhaka month boundary or the existing dated complimentary membership expiry, whichever is earlier. Legacy undated memberships are supported, consistent with the existing complimentary chat quota window. An allowance change or plan switch within the same month does not create a second complimentary grant. The previous documented one-off maintenance grant reference (`complimentary:<user-id>:YYYY-MM`, source `admin_adjustment`) also suppresses duplicate monthly issuance. Unrelated manual adjustments and purchases do not replace monthly grants.

Disabling complimentary access prevents future issuance; it does not retroactively revoke already-issued credits. Earlier membership cancellation, transition to paid membership, and any compensating credit reversal remain separate accounting decisions. Request-time entitlement checks still apply. A later paid subscription can receive its own authorized paid-cycle allowance. The existing paid subscription service's allowance-effective-date rules are unchanged.

## Verify

```bash
sudo -u postgres psql -X -P pager=off -d pm_circle <<'SQL'
SELECT plan_code, version, monthly_credits, active_from_utc
FROM ai_plan_allowances ORDER BY plan_code, version DESC;
SELECT user_id, available, reserved, spent_lifetime
FROM ai_credit_wallets ORDER BY user_id;
SELECT user_id, source, source_ref, total, available, expires_at
FROM ai_credit_grants WHERE source = 'complimentary_cycle' ORDER BY id DESC;
SELECT kind, available_delta, reserved_delta, consumed_delta, created_at
FROM ai_credit_ledger WHERE user_id = 16 ORDER BY id DESC LIMIT 10;
SQL
```

A new grant creates a wallet increment, grant row, ledger event and system audit event in one transaction. Audit uses a null actor rather than impersonating an administrator and hashes the plan allowance snapshot. Credit amounts follow the approved plan allowance, not a CLI argument. Credits and provider tokens remain separate. The Course AI shared reply quota still applies independently: the missing Plus `feature:ask_ai` quota policy previously observed on production must be configured through the existing quota management screen before Plus members can use Course AI. Do not bypass this or alter plan entitlement/credit tariffs to make a test pass.

## Tests

Run in an isolated local environment with Composer dependencies and required PHP extensions installed:

```bash
composer install
php artisan test --filter='AiComplimentaryGrantTest|AiGatewayIntegrityTest'
```

The updated tests cover all eligible Plus and Pro members, new-member inclusion, renewal, idempotency, changed allowances, disabled flags, ineligible accounts, expiry, manual reference deduplication, paid-term exclusion, invalid/targeted CLI calls and missing/zero/future allowance policies. PHP syntax checks and a standalone SQLite candidate-query check passed in the artifact environment; Laravel integration tests could not run because vendor dependencies and PDO database drivers were unavailable. No production database or configuration was modified during artifact preparation.
