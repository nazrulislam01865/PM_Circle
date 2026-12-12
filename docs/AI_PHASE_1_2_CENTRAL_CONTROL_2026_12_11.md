# PMwaypoint: AI central control, phases 1 and 2

Source: Archive 2(3).zip and the supplied six-phase implementation guide (pages 3–6). This is a staged implementation patch, not a certified production release. Phase 3–6 feature optimization and rollout are deliberately not included.

## Administration

- AI Management > Connect AI: register, assign and explicitly verify each independent provider credential. Existing dedicated credentials and feature selections are unchanged. Do not rotate credentials to evade provider quota or spending limits.
- AI Management > AI features: use the existing feature settings or the module shortcuts. The same shared connection header displays current cached provider restrictions, a retry time when available, and whether administrator remediation is required.
- AI Management > Usage & limits: retain the existing shared member wallet, approved tariffs, credits, plan entitlements, provider spending limits and audited reconciliation. No new admin settings screen, pricing or allowance table.
- Advanced routing: the existing explicitly configured fallback is eligible only for definitive credential/model-access failures before paid usage, not quota, rate-limit, ambiguous outcomes or a credential spending cap. The image connection remains the existing shared dedicated editorial image connection.

## Phase 1: provider admission

The existing AiHttp transport is the shared admission boundary for OpenAI Responses, Anthropic, Gemini, Course safety, research, resume extraction, credential diagnostics and editorial images. It uses a credential identity HMAC (not the secret) and cache locks. Every outgoing call checks the current restriction and capacity. There is no database query at the HTTP guard. The credential-wide capacity default is three, configurable by the existing deployment configuration through PM_AI_PROVIDER_MAX_CONCURRENT (1–20). All workers must use the same shared cache/locks (Redis in production). This is an admission ceiling, not a claimed provider RPM/TPM limit.

Temporary throttling/outages respect Retry-After seconds/date and never shorten an observed restriction. Definitive billing/quota/auth/model/permission restrictions persist until an explicit successful verification of the affected credential/operation or a changed credential/model route. A successful credential test is not proof that every feature operation is working. Permission/model errors are scoped where possible. Same provider host and same actual credential share capacity and quota; distinct keys remain separate. The archive does not supply a verified provider organization/project limit identity, so do not infer that differently named keys share a provider project. Independent safety checks and existing provider restrictions remain in effect.

The original 5xx/timeout is ambiguous and is not automatically replayed. Later locally blocked requests are rejected before HTTP. Status views use the existing saved status plus a cache-only restriction lookup. Explicit lightweight credential checks remain one operation; explicitly requested full operation tests retain existing mandatory safety/generation checks. Feature and Trend diagnostics serialize active tests, including concurrent administrators; another administrator's private polling identifier is not returned. Successful feature/Trend diagnostic cache validity is five minutes. No automatic connection-test polling or additional billable check is introduced. Existing historical credential health is retained.

## Phase 2: execution and accounting

Keep the existing gateway's transaction, client request identity, request rows, wallet allocations and ledger. New submissions during an active primary rate/quota/outage restriction are rejected before reserving member credits. A due queued request is atomically claimed, with execution_attempts incremented and a renewed lease. An early or duplicate delivery cannot claim a running/completed request or a queued request before retry_at.

A definitive retry-safe rate limit/local unavailability before any known paid stage may defer the same request, same route, and existing wallet/provider holds. Maximum three accepted execution attempts per request, with bounded local backoff (30, 60 seconds, up to 10 seconds jitter), never shorter than Retry-After. Queued jobs are delayed without sleeping. The outbox recovers missing deliveries. Sync queues cannot delay; the scheduler/outbox must run or use the recommended local database queue. If a provider delay exceeds the configured request lease, terminate the confirmed rejected request and release the member hold rather than retain it indefinitely; the transport still honors the full provider delay. Requests with partial paid usage are not replayed; known usage is recorded separately. Unknown outcomes retain reservations and require the existing audited reconciliation process. A failed duplicate delivery does not invalidate a current live worker's claim. Existing daily review synthetic diagnostic recovery is retained; it cannot replay or settle the previous unknown operation automatically.

Existing editorial correction/research/publication policies remain separate. This patch bounds each accepted queued request, but does not yet establish a single physical-call counter across an entire multi-request research/correction/cover chain. That cross-stage orchestration remains to be verified/implemented alongside the later workflow optimization. Member API responses include a deferred retry_at value, and central admin connection headers display retry times. Existing member presentation is otherwise retained.

## Database

One additive migration: 2026_12_11_170000_add_ai_execution_retry_state.php adds execution_attempts (default 0) and nullable retry_at to ai_requests. No backfill of historical provider call counts is invented. No new table, no credential/tariff/credit balance migration, no destructive changes. Deploy the migration before starting workers on the new code. Historical unknown rows are not automatically refunded or replayed.

## Verification completed in this environment

- 17 new dependency-free PHP policy assertions: passed.
- Existing AiHttpPolicyCheck (13), AiFailureMessageCheck (267), SharedAssistantAllowanceCheck (21), ProviderSafetySmoke (23), CareerTrendGenerationCheck (29), DailyChallengeTemplateCheck: passed.
- 61 selected Node source regression tests: 47 pass, 14 fail, identical failed-test names before and after (one test updated to follow the centralized timeout helper). Do not treat the existing failures as resolved.
- PHP syntax and TSX transpilation: checked for all changed code files. This is not a full Laravel or TypeScript type check.
- CareerTrendArticleTemplateCheck is blocked by missing mbstring, including on the original project.
- Added actual Laravel HTTP-fake and wallet/queue tests to AiHttpCooldownTest and AiGatewayIntegrityTest; these must be executed with installed dependencies and isolated PostgreSQL. Composer dependencies, PHP mbstring/PDO database driver, Node dependencies and live provider/Redis staging are unavailable here. Network dependency installation failed. No live provider was called; no production deployment performed.

## Local/staging verification and rollout

Apply the patch to a clean copy of the latest code, review git diff, and back up the staging database. Use the project's installed dependencies, PHP 8.4 extensions and a supported Node version. Run migrations on an isolated database first. Do not run RefreshDatabase tests against production.

    php artisan optimize:clear
    php artisan migrate:status
    php artisan migrate
    php tests/Regression/AiCentralPhase12PolicyCheck.php
    php tests/Regression/AiHttpPolicyCheck.php
    php tests/Regression/SharedAssistantAllowanceCheck.php
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiHttpCooldownTest|AiGatewayIntegrityTest|LessonAiAssistantTest|NanoCourseSafetyTest|FeatureSettingsTest|CareerTrendConnectionTest|AiWorkspaceCompletionTest'
    npm run types:check
    npm run build:ssr

The supplied phpunit.phase12.xml targets pmwaypoint_phase12_test on PostgreSQL; confirm this is an isolated test database and the database exists. Use Redis shared cache for a separate concurrency staging test, and confirm queue retry_after exceeds actual job timeout and leases exceed worker timeout. With an approved test budget, smoke-test each assigned independent key, two concurrent member submits, one queued retry, one unknown outcome/reconciliation, a Daily Challenge and Trend draft, and the dedicated image connection. Check all ledger invariants, provider request counts and no API calls from status reads. The remaining acceptance gates require those actual integration and staging results.

Only after staging passes, deploy code, migration and rebuilt assets as one release. Drain or stop workers before changing code; do not discard queued or uncertain work. Keep the existing Redis queues and Supervisor/Horizon setup. After migration and cache optimization, restart the existing queue workers and verify the scheduler/recovery command. Roll back code/assets/config together if necessary; additive columns may remain until all old/new in-flight requests are reconciled. Never run a destructive migration rollback against production in-flight AI requests.
