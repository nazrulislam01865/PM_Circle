# Shared AI provider cooldown and request reduction

Base: Archive 2(1).zip. The AI domain, Daily Challenge domain, Careers domain and pm-ai configuration PHP files match the supplied Archive(4).zip (before the /home change). This does not establish when the morning outage began or its provider-side cause.

## Changes

- All eight existing AI HTTP client construction sites use `AiHttp`. No new provider calls, dependencies, models, prices, quotas, credit tariffs, migrations or routes.
- The same provider host and actual credential share a cooldown via the existing application cache, even when the credential has multiple database IDs or different AI features use it. The cache identifier is a keyed HMAC, not the credential itself. Use shared Redis and the same APP_KEY on web/queue workers. No raw upstream bodies, keys or private content are logged. Actual first rejection per window records a safe provider request ID, category, host and duration.
- A definitive upstream 429 (or 402 quota rejection) opens the cooldown. Honor Retry-After seconds or HTTP-date (bounded at seven days); default 60 seconds for rate limit, minimum 300 seconds for quota. Later attempts return a definitive local 429 with the actual category, without reaching the provider or adding usage. Already in-flight requests cannot be recalled. The guard is conservative across model/operation types on one key. Different keys can still share a provider project quota; the application cannot infer that relationship from secrets. The cooldown is not a distributed RPM/TPM scheduler.
- Remove the legacy boolean credential-backoff check that mislabeled any cached credential failure as rate limit and bypassed cooldown entirely on a single route. Existing health reporting and credit/budget settlement remain. Provider auth and permissions are not mislabeled as rate limits. Direct diagnostics use the same configured OpenAI endpoint. Ambiguous timeouts are not replayed.
- Career Trends no longer buys an optional second initial search merely for publisher variety after meeting the configured minimum source count. Evidence validation and mandatory safety/quality checks are preserved. Genuine insufficient evidence and content correction still use existing bounded retries. Trend research/writing rate or quota failures now require manual retry after recovery rather than automatic research/writer retries. Daily Challenge retains its configured bounded recovery policy; the shared outbound cooldown prevents actual requests during the window. No change to explicit configured failover on different credentials.
- Normal successful course chat still uses input safety, generation and output safety (3 provider calls). Other operations retain their existing safety rules. No removal of mandatory safety checks or credit accounting. Read-only polling is not a provider request.

## Verification

Standalone `AiHttpPolicyCheck.php` (13), `ProviderSafetySmoke.php` (23), `CareerTrendGenerationCheck.php` (29), `AiFailureMessageCheck.php` (267) passed. PHP lint passed for all changed PHP files. Laravel and Guzzle integration, Redis multi-worker behavior and live provider verification require the installed dependencies and configured environment. New `AiHttpCooldownTest` tests same-key cross-endpoint cooldown, expiry, different key isolation and quota/permission distinctions. Run it before production deployment. No real API was called in preparing this patch.

## Deploy

Apply patch into existing checkout, retaining .env, storage, DB and existing /home configuration. No migration. Build frontend with the same launch mode as target (the shared error message changed); use existing supported Node version. Do not indiscriminately clear Redis or replay failed/unknown jobs.

```
php tests/Regression/AiHttpPolicyCheck.php
php artisan test --filter='AiHttpCooldownTest|NanoCourseSafetyTest|AiGatewayIntegrityTest|CareerTrendResearchTest'
npm run build
```

Use isolated test database. After deploying reviewed build and source, gracefully restart workers (`php artisan queue:restart`), verify existing Supervisor status. Do not run a duplicate worker just for this update. Check cache.default is redis/shared and queue.default is existing async configuration. No need to alter credit rates or configured providers. Check recent provider errors without printing API keys or private request bodies:

```
php artisan tinker --execute='dump(DB::table("ai_requests")->where("created_at", ">=", now()->subHours(6))->whereNotNull("error_code")->select("feature_code", "provider", "model", "error_code", DB::raw("count(*) as total"))->groupBy("feature_code", "provider", "model", "error_code")->orderByDesc("total")->get());'
php artisan tinker --execute='dump(["cache"=>config("cache.default"),"queue"=>config("queue.default")]);'
grep -h "AI provider cooldown started" storage/logs/laravel*.log | tail -20
```

After provider cooldown, submit exactly one member AI request and inspect final status; do not run Test All repeatedly. If provider returns insufficient_quota, fix the provider account billing/usage limits. If it returns rate_limit_exceeded, review provider project/model RPM/TPM and background workload. This code cannot reset the provider quota. If permission is denied, review assigned credential scope. Do not reset ai_requests, holds, credits or unknown outcomes. No production deployment or live recovery has been verified here.
