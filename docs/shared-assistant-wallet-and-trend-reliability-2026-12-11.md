# Shared assistant wallet and Trend generation reliability

Base: Archive 4.zip (December 11). Includes the earlier Trend template retry/diagnostic patch, which was missing in that archive.

## PMP and course assistants

The existing wallet already reserves the feature's configured credit tariff and settles it exactly once with a successful validated reply. Provider tokens, member credits, chat counters, provider budgets and concurrency are different quantities. The legacy local PMP bootstrap can deliberately set the charge to zero. The actual production rates and individual limits cannot be established from source code alone.

`PM_AI_SHARED_ASSISTANT_ALLOWANCE=true` (new default) makes the shared member wallet the primary paid-assistant allowance for PMP explain/follow-up and Course/legacy Ask AI. Positive legacy plan daily, cycle, per-conversation and PMP token limits now resolve to the existing platform safety ceilings; stored policies are not rewritten. Explicit zero limits, active member-specific overrides, concurrency, global rate limits, provider spending budgets, plan entitlement, ownership, safety checks and idempotent settlement remain enforced. An override can intentionally retain a smaller positive allowance. A disabled or unconfigured feature is not granted access by this change. Actual provider tokens continue to be tracked; credits remain the existing admin-approved fixed charge per successful reply. Other paid features keep their existing charging policies.

A zero or negative tariff for a paid assistant now stops admission with `AI_CREDIT_RATE_NOT_CONFIGURED` instead of silently generating free replies. Set each assistant's approved positive `Credits per request` in Admin > AI usage management (central feature limits). No commercial rate is invented or changed automatically, no balance is reset, no past request is recharged. Explicit local zero-charge testing is still possible with `PM_AI_SHARED_ASSISTANT_ALLOWANCE=false` and `pm-ai:setup-pmp-chat --local-test`; this restores the legacy cap mode. Do not use that mode to test real paid credit deduction. If an operation is disabled, its separate settings may still store a zero tariff.

The assistant read models show the real shared wallet balance. Course AI refreshes after terminal completion or failure; rate, budget, allowance and missing tariff messages are distinct. PMP shows a separate provider-token safety limit rather than calling it a credit balance.

## Trends

The uploaded base lacked the previous retry patch. Restored exact rule diagnostics, safe corrective feedback, real request status in the draft popup, and previous standalone checks. New OpenAI writer schema constrains category, article type, language, allowed section kinds, source IDs, canonical URLs, and supplied titles/publishers/publication dates from the already collected evidence; it does not change connection diagnostics or old schema versions. Pinned event-date window is supplied to the writer. Backend validation still checks correct per-source pairing, dates, required sections, word counts and evidence. Source errors now retain a bounded reason; body-length errors retain only the numerical observed count and feed it into the existing correction. No additional provider calls, model changes, new database reads in the normal path, migration, or automatic publication bypass. Existing Gemini/Anthropic paths retain strict server validation and improved instructions, without OpenAI-specific dynamic schema constraints. Research, originality and safety guards remain.

Old generic errors cannot be reconstructed. Retry draft #121 only after the patch and after confirming its prior request is terminal failed. The new attempt will record its specific rule. Provider_status_unknown/running requests must not be manually reset or blindly retried. A no_publish decision is a valid editorial outcome, not a technical error.

## Local verification

Set in local .env (do not replace the whole file):

```
PM_AI_SHARED_ASSISTANT_ALLOWANCE=true
QUEUE_CONNECTION=database
DB_QUEUE_RETRY_AFTER=180
```

Confirm `jobs` table exists before using database queue. Use the existing migrations if missing and review them first. Clear cached configuration; start queue workers and scheduler in separate terminals. Stop old workers gracefully first.

```
php artisan optimize:clear
php artisan queue:restart
php tests/Regression/SharedAssistantAllowanceCheck.php
php tests/Regression/CareerTrendArticleTemplateCheck.php
php artisan test --filter='AiGatewayIntegrityTest|LessonAiAssistantTest|CentralFeatureLimitsTest|CourseAssistantConfigurationTest|PmpLocalTestBootstrapTest|CareerTrend'
npm run types:check
npm run build
php artisan queue:work database --queue=ai-editorial,ai-interactive,default --sleep=1 --tries=1 --timeout=120 -v
# separate terminal:
php artisan schedule:work
```

Use the project's isolated test database, not production. Integration tests are added but not executed in this container because vendor dependencies and database driver are missing. The TypeScript syntax check is not a full build. The template standalone suite ran with a temporary iconv/ASCII case-folding compatibility shim for missing mbstring; the shim is not distributed. The selected Node regression suite passes 19/27 on both the original and modified source. Its eight pre-existing failures are not claimed fixed.

## Production verification

Do not replace production .env or storage. Keep the existing Redis connection (not sync), approved provider credentials, pricing, source settings and queue names. Restart workers after deployment; verify default, interactive and editorial workers are active, scheduler runs `ai:recover` and `ai:prepare-trends`. Confirm queue retry_after exceeds the actual job timeout; existing Redis defaults are 180 seconds and Trend write jobs 80 seconds. A 120-second worker timeout is suitable with these defaults, not a blanket instruction to modify existing Supervisor settings.

```
php artisan tinker --execute='dump(["connection"=>config("queue.default"),"interactive"=>config("pm-ai.queue"),"editorial"=>config("pm-ai.editorial_queue"),"shared"=>config("pm-ai.shared_assistant_allowance")]); dump(DB::table("ai_features")->whereIn("code",["pmp_explain","pmp_followup","lesson_ai_assistant"])->get(["code","enabled","credit_tariff","model"]));'
php artisan schedule:list
sudo supervisorctl status
```

Use a test member with sufficient current available credits and approved positive tariffs. Send four PMP messages and four Course AI replies. Verify each completed request's `final_charge` equals the admitted tariff and the member wallet decreases by the combined amount. Provider tokens are reported separately. Failures release holds. Verify actual `ai_requests` and `AiCreditService::balance()` with a user ID. If a member is still stopped, inspect the exact error, current effective policy and active member override, without weakening ceilings.

For Trends, generate one test draft through the configured connection, wait for a terminal result, inspect exact diagnostics, verify source metadata and required article order, review and approve only a valid draft. Live generation and production connectivity have not been verified here. Do not claim a guarantee until those checks pass on the actual server.
