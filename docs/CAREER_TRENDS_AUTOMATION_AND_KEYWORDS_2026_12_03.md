# Career Trends automation and persistent editorial keywords

Base: Archive 7(1).zip. This change reuses the existing AI Workspace provider routing, budget, queue, moderation, editorial draft and publication services. No database migration or additional dependency is required.

## Administration

- AI Settings > Career Trends: configure automation (off by default), daily/weekly frequency, publication time/time zone, lead time, audience, optional persistent comma-separated keywords, title pattern, sections, language/tone, summary and body instructions. Save settings before generating. Title patterns support `{week_start}` and `{publication_date}`. Preview is the next complete generation window, not a provider request.
- Verify current source excerpts in the existing source workspace. Scheduled generation uses up to eight recent, dated, verified sources within the configured lookback. If the minimum is unavailable, no AI request is sent. This does not implement web scraping or web search; administrators must maintain the verified source pool.
- Run a manual test draft using selected verified sources. Refresh the drafts list to inspect the result and safe error code. All reports require editor approval; scheduled reports release at or after their saved publication time (scheduler checks every 15 minutes). Disabled automation pauses both scheduled generation and automatic release. An authorized editor can publish an approved report after the saved time using the existing manual publication workflow.
- Daily Challenge > Setup > Topics & content: optional persistent keywords bypass topic/domain rotation and topic cooldown, while preserving difficulty mix, generation template, approved tags, moderation and similarity review. Clear keywords to restore existing rotation. In keyword-led mode, failures are held rather than publishing a potentially unrelated backup; existing retry limits still apply.

## Scheduling and safeguards

The command `ai:prepare-trends` is registered every 15 minutes under the existing AI/editorial switches. One date-keyed draft per scheduled slot uses the existing unique constraint and row lock; a failed provider request is not automatically replayed. Missed publication windows do not backfill old drafts. A manual test request remains available for recovery. The existing provider/source safety policies remain in place. Actual generated source URLs must belong to the pinned verified input and meet the configured distinct minimum; only cited, still-verified sources are associated with the published report. No provider-generated claim is independently fact-checked by this implementation: editor review remains mandatory. Existing public trend listing and detail routes remain unchanged.

## Verification and deployment

Pure PHP schedule boundary tests and Node regression checks were executed. One older regression checks for a retired Post Check moderation label and also fails in the supplied base archive. New PHPUnit unit and feature tests are included but require installed Laravel dependencies and a dedicated test database. No live AI request or production build was verified here.

Apply files, `php artisan optimize:clear`, `npm run build`, `php artisan queue:restart`. Ensure the existing Laravel scheduler and editorial worker are running. Check `php artisan schedule:list` for `ai:prepare-trends`. Run `php artisan test --filter=CareerTrend` and `php artisan test --filter=DailyChallenge` using a dedicated test database before production deployment. `php artisan ai:prepare-trends` can generate and publish real due reports when enabled, so run it only when intended.
