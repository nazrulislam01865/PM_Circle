# Career Trends automatic research

## Configured AI connection only

Native OpenAI Responses `web_search` uses the existing Career Trends `trend_draft` primary credential and model, with no additional API key. Select a model and key that support Responses web search in AI & fallback. The text connection test does not prove tool support; the research run fails with a clear error if the tool is rejected. Gemini remains available for generation with manual evidence; its native grounding is not implemented because its redirected citation URLs cannot safely be treated as original publisher URLs. No silent provider/model switch occurs during research. Normal report-generation fallback routing remains unchanged.

In Topics & content, approve the search fee per call and estimated research reservation (USD), maximum tool calls and daily research requests. Pricing is not hardcoded. The reservation must cover the maximum configured tool fees plus an appropriate allowance for tokens; actual costs are reconciled through the existing AI budget/usage service using model pricing plus metered search calls. The reservation is an estimate, not a hard provider spending cap. Prefer using a shared Redis rate limiter. Existing saved publisher domains remain intact; new installations have no mandatory publisher allowlist. Adjust domain rules to your intended market.

Research output is accepted only when the exact URL is returned by native search metadata/citations. Dates and paraphrases are model-reported, not independently verified against full source pages. Sources are labelled research, not human verified; editor approval remains required. No arbitrary page fetching occurs. Check applicable provider terms and editorial rights before publishing. Search summaries are encrypted and bounded.

Official API reference: https://developers.openai.com/api/docs/guides/tools-web-search

## Deployment

Back up the database and commit/back up your current code first. Copy the full archive's files into the existing project (do not replace `.env`, production storage or existing database). Ensure PHP 8.4 and the project's supported Node version are used.

```sh
composer install
php artisan optimize:clear
php artisan migrate --force
npm ci
npm run build
php artisan queue:restart
php artisan test --filter=CareerTrend
```

Use `QUEUE_CONNECTION=redis` or another asynchronous queue and keep the existing `ai-editorial` worker and scheduler active. Worker timeout must allow 65 seconds and the queue retry_after must exceed that timeout. Restart persistent Horizon/Supervisor workers as appropriate for your deployment. Do not run tests on a production database.

Admin > Career Trends > Setup > Topics & content: verify the saved existing freshness and minimum-source settings; use 30 days / 3 sources / maximum 8 as a starting point. Adjust publisher domains to fit your market. Automatic research is enabled by default; disabling it restores the existing verified-source workflow. Set unique headlines and quality criteria as desired. The default self-assessment minimum is 85/100, not an independent fact-check. Then use Reports > Generate test draft. The normal dialog needs only optional report focus. Advanced manual source selection remains available.

## Behavior

* Immediate draft admission uses a unique slot and after-commit job dispatch. Research claims are locked. Search evidence must have an HTTPS URL, match allowed publisher domains, have a recent model-reported page date, contain a non-empty excerpt, and include at least two distinct hosts. URLs are deduplicated and normalized. Existing verified sources are not overwritten.
* One native Responses request per research attempt, with configurable tool-call and daily request limits. Research retries for temporary search failures and insufficient evidence are bounded and scheduled; a definitive rejected report output can be retried from the same evidence through the existing paid AI admission. Unknown/ambiguous AI provider outcomes are never automatically retried. Research attempts and request counts are visible on draft lists. AI request history retains its existing list format.
* The generation model returns an optional structured five-criterion self-assessment; Laravel validates the five integer subscores and sums them. Failed threshold or exact duplicate headline/summary blocks the draft. The quality check does not independently verify claims. Human edits invalidate the previous self-assessment. Publication remains subject to the existing editor approval, publication time and cover-image readiness policy. The content history is bounded, not a comprehensive plagiarism check.
* All existing published records and manually verified sources remain intact; one additive migration permits null verifier for automatic evidence and adds research/quality metadata. No existing saved settings are overwritten; new keys fall back to defaults. The migration rollback intentionally refuses to run while automated source records exist.

## Verification

See validation report for checks actually run. Laravel feature tests with fake HTTP/queue are included but not executed in this environment (vendor and node_modules unavailable). Live search, real AI output, DB migration, browser and full build must be validated locally before production. No real key or paid API request was used during this update.
