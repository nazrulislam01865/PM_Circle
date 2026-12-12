# Career Trends — research and release correction

Base: Archive 4(1).zip. Changes are limited to Career Trends, a scoped editorial release option, and central AI configuration. No new migrations or dependencies.

## Research settings

The obsolete search fee and research reservation inputs have been removed. Old saved values are ignored on reads and discarded the next time settings are saved. A bad historic value cannot block a new search. Existing AI model prices and the global, editorial, feature and credential budgets still apply. Research uses the configured OpenAI Responses connection; no new API key or model is introduced.

The standard web search tariff is centrally configurable (`PM_AI_WEB_SEARCH_PRICE_USD`, default 0.01 USD per search action, based on https://platform.openai.com/pricing/ at implementation). It is not an automatically fetched tariff; update it centrally if the provider changes prices. The budget admission estimate uses that tariff, configured maximum calls, approved input/output token rates and a configurable estimate of input tokens per search call (`PM_AI_TREND_RESEARCH_INPUT_TOKENS_PER_CALL`, default 8000). Actual reported usage and counted search actions are settled through the existing accounting service. This estimate is not a guaranteed provider-side spending cap.

Research has an independent configurable output allowance (`PM_AI_TREND_RESEARCH_OUTPUT_TOKENS`, default 4096; `PM_AI_TREND_RESEARCH_MAX_OUTPUT_TOKENS`, default 8192, or the higher existing report limit). A retry increases the allowance within this bound. The research timeout is centrally configurable (`PM_AI_TREND_RESEARCH_TIMEOUT_SECONDS`, default 45, capped at 50); the job timeout remains 65 seconds. The configured model is never replaced. GPT-5/6 families use low reasoning for native web search. The prompt requests short evidence records and avoids previously collected URLs. Only complete JSON objects are accepted from an output-token-truncated response, and all original URL provenance, domain, date and minimum-source checks remain in force. Other incomplete response types are not salvaged. Ambiguous request outcomes still require existing reconciliation rather than an unsafe replay. Research output allowance/usage are shown in diagnostics.

## Review / approval / release

A research-stage draft has no report to review. When generation succeeds the row displays Review & approve; an open details dialog fetches the report once when its list row signals that content has become available. Approval is a separate explicit confirmation, and an optional note is recorded in the audit log (a standard action description is used if empty). After approving, the same dialog refreshes and displays Release now. The user must confirm early release. The new Career Trends-only release endpoint reuses the locked publication transaction, requires a human-approved draft, valid source references, and a ready cover if enabled. It may override a future scheduled date only when explicitly requested; ordinary scheduled publication remains unchanged. Repeated release cannot create another article. Daily Challenge routes and behavior are unchanged.

## Apply and verify

Back up the code and database. Copy patch files or extract the full archive into the existing project root; preserve .env, storage and database. Run `php artisan optimize:clear`, `npm run build`, `php artisan queue:restart`. Rebuild frontend assets rather than relying on included old build output. Restart the editorial worker through the existing Supervisor process when deploying. No migration is added in this patch; ensure earlier research migrations were applied. Retry draft #41 if eligible; check Run history and diagnostics. Test a complete draft, approve, release, and inspect public listing. Confirm required cover behavior and scheduled publication separately.

## Verification

22/22 pure PHP research contract checks; 13/13 changed PHP syntax checks; 2/2 TSX transpilation checks; 22/23 selected Node regression assertions passed (the one failure is an unchanged Daily Challenge controller history assertion). Three new Laravel feature tests cover old pricing settings, truncated research, and permission/approval/early release/double-release protections; they are not executed because vendor dependencies are absent. Frontend build cannot run without installed Node dependencies (`vp` missing). No live AI call or production deployment was performed. The actual provider payload for draft #41 was unavailable, so the precise incomplete-response reason cannot be confirmed.
