# PMwaypoint - Trends & News template upgrade

## Scope and audit
The supplied PMwaypoint_Trends_News_AI_Template.docx is the editorial source of truth. The previous implementation generated a generic Markdown career report, lacked a validated news article structure and metadata, and used a 200 words/minute reading-time fallback. The update applies the explicit template rules rather than copying the illustrative article (whose example summary is shorter than the specified range).

## Implemented
- Version 4/5 of the trend_draft structured response contract: ready, needs_review, no_publish; category, article type, geography, English language, original event date, 3-5 distinct tags, source metadata and optional image brief/alt.
- Validate 8-16 word headline, 25-45 word summary, 250-400 standard or 120-200 brief body, required opening, 2-4 key findings, why it matters, and sources. Optional local relevance and next steps can be configured. Flexible headings and source ID references retained. Reading duration computed from prose at 130 words/minute, rounded up.
- Topics & Content: primary category, article type, article length, excluded topics, required/optional sections and existing writing instructions. Legacy settings normalized in memory. Source links/dates and unique headlines are mandatory. Changing article type in the setup UI selects its recommended freshness window; administrators can adjust it.
- Existing research provider requests authoritative primary evidence, original publication dates, exact retrieved URLs and relevant material. Server checks date windows, source identity and citation membership using existing evidence; source-reported dates are not human verification. Legacy index-only records must be rediscovered before use by the new contract. Reuses existing research, accounting, queue and retry paths. No new AI operation added.
- Ready output enters the existing review/approval/release workflow. No-publish ends the slot without a technical retry. Needs-review without valid article retains the reason for editorial review and cannot be released. Invalid template output follows existing bounded corrective retry policy. Existing drafts remain readable under their previous schema versions.
- Category, geography, article type, event date, tags, source titles/publishers/dates, alt text and reading time saved using existing presentation JSON and source associations. Editor changes preserve structured sections, citations and word limits. Article cards/detail display metadata and AI attribution. Existing historical articles are not regenerated or overwritten.
- Existing optional cover workflow uses the returned editorial image brief; if image generation fails or is unknown, a validated article can be released without a cover. Existing shared cover settings are not overwritten.

## Intentionally retained / limits
- No database migrations, new tables, packages, new AI calls or new per-article read queries. One conditional update upgrades a previously discovered research source lacking a publication date when it is rediscovered with an explicit date. Existing query/queue and credit architecture retained. No benchmark has been run.
- Existing editor-approval requirement, daily/weekly one-story-per-slot scheduler and English-only generation are retained. Automatic publication, multiple articles per day, Bangla output and older-than-12-month evergreen override are optional recommendations not implemented here. The original date precision is calendar-day, not an exact rolling 72-hour timestamp. Freshness is validated at research/generation; delayed publication still needs editor scrutiny.
- Primary-source preference, independent corroboration, factual accuracy and article semantics are editorial instructions, not guaranteed by structural validation. Search-returned URL identity is checked, but no independent HTTP re-fetch or claim-level fact checker is introduced. Existing title/summary duplicate checks and recent-history context remain; no event fingerprint or semantic-similarity engine added. Existing configured retry/fallback policy retained (not hard-coded to exactly two plus one).
- The 16:10 ratio is editorial guidance and depends on supported settings in the shared image connection. No forced resize or alteration of Daily Challenge image settings. Source metadata and generated article body are kept in the existing data structures; historical data remains unchanged.

## Actual verification
- PHP lint: 20 changed PHP files passed.
- TypeScript/TSX parse/transpile: 5 changed files passed, zero syntax diagnostics. Not a dependency-aware type check or production build.
- New standalone CareerTrendArticleTemplateCheck.php: 27 checks passed (valid and invalid shapes, citation provenance, dates, length, edit preservation, non-ready outcomes, older schema).
- Existing standalone checks: CareerTrendEvidenceCheck 39, CareerTrendGenerationCheck 29, CareerTrendCoverPromptCheck 34, CareerTrendTitleCheck 14. Total 143 standalone checks passed, including 27 new checks. This container lacks mbstring, so ASCII-only fixtures in the article-template and title checks ran using a temporary mb_strlen/mb_strtolower shim. The shim is NOT shipped; production must have mbstring.
- Node Career Trend regression suite: 30/34 passed; original archive also 30/34 passed. The same four pre-existing static assertions fail: Daily Challenge history wiring, old one-click generation regex and two Career Trend setup label assertions. No new failure in that suite.
- Laravel test attempt blocked by absent vendor/autoload.php; the archive has no vendor or node_modules. Frontend build attempt blocked by missing vp executable. Updated mocked integration fixtures are included, but not executed. No live AI requests, production deployments, database changes, or actual generation latency measurements performed.

## Apply and test
Use the patch archive to overlay changed source files onto the exact supplied baseline (prefer a clean Git branch). Keep your local .env and storage, and review git diff. The full archive contains the supplied project source without stale public/build assets; rebuild locally before deployment. Run on the existing configured local project with its supported PHP/Node versions:

```bash
composer install
npm ci
php tests/Regression/CareerTrendArticleTemplateCheck.php
php artisan test --filter=CareerTrendResearchTest
npm run types:check
npm run build
php artisan optimize:clear
```

Use a dedicated test database for PHPUnit, never production. Open Admin > Career Trends > Setup > Topics & Content. Save article type, length, source freshness, optional sections, keywords and source policy. Generate a test draft with the configured AI connection, check headline/summary/sections/metadata/source dates and links, approve, release, and verify the public article. Confirm the configured image ratio if using a cover. After verification, deploy through the existing Git workflow, build frontend assets using supported Node and restart the existing queue workers (`php artisan queue:restart`, or `php artisan horizon:terminate` if Horizon manages them). No new migration is needed for this patch. Do not deploy unverified changes directly to production.
