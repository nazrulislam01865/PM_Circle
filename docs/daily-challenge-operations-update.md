# Daily Challenge operations update

## Scope
- Existing admin challenge list now shows the configured next generation time (Dhaka), draft/request timestamps, generated/ended time, topic, difficulty, pinned keywords, current request state, retry countdown, and publication/expiry timestamps. The list keeps 10-item pagination. Mobile uses stacked rows.
- A single client clock updates countdowns. A selective Inertia reload refreshes active visible drafts about every 15 seconds; it pauses when the browser tab is hidden, an editor is open, or a submission is running.
- AI & fallback shows a provider/model/timeout/fallback summary, a numeric timeout and slider, and a local-only timeout simulation. The OpenAI generation call now honors the supported 8–45 second timeout. Safety calls retain their separate 10-second timeout; Daily Challenge jobs have an 80-second worker timeout. The queue connection's retry_after must exceed 80 seconds (existing default: 90 seconds).
- A corrective generation is delayed 30 seconds on the same draft, with a separate metered request. Recoverable failed requests retain the 30-minute/180-minute policy. The row displays retry eligibility. Private test retries require an administrator action and never publish. Ambiguous provider outcomes and safety rejection are not blindly retried.
- Cooldown checks include configured keywords, topic reservations, published content (including assessment criteria), private tests, failed and queued requests, and nearby future slots. Failed attempts keep their reservation; retries of the same draft are excluded from self-conflict. A depleted pool blocks admission rather than repeating. The cooldown uses Dhaka calendar dates, including the boundary day. Manual approvals and backup assignment/publication are checked.
- The saved generation template remains authoritative. Deterministic checks supplement independent semantic review for explicit tag counts, approved distinct tags, required primary domain, criterion count, 10-point total and explicit title limit. Keyword-violating candidates are not retained as reviewable output. A human editor remains responsible for semantic review of manually edited content.
- No new schema migration. Existing historical drafts are not automatically deleted or rewritten. Existing historical duplicates may block publication until corrected or the cooldown expires.

## Validation before deployment
Run from the project root after installing the project's locked dependencies:
```sh
composer install
npm ci
php artisan test --filter=DailyChallenge
php tests/Regression/DailyChallengeTemplateCheck.php
node --test tests/Regression/dailyChallenge*.test.mjs
npm run types:check
npm run build:ssr
```
The archive does not include vendor or node_modules. Full Laravel integration tests, actual Vite build, browser rendering and live AI calls were not performed in the editing environment. Source syntax and the standalone PHP/Node regression checks were performed.

## Production checks
Keep the existing `.env`, storage, secrets and database. Verify the production queue retry_after is greater than 80 seconds; restart editorial workers after deployment. Configure real rotating keywords (e.g. Hybrid) under Topics & content, not merely in the approved tags list. Configure enough distinct topics for the chosen cooldown plus test demand. Test generation with the actual gpt-5-nano credential and check request stage diagnostics. Do not disable moderation or retry uncertain outcomes. The shipped archive contains source, not stale SSR output; rebuild assets before release.
