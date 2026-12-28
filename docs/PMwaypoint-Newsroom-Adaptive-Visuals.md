# PMwaypoint — content-led Newsroom visuals and adaptive article pages

## What changed
This release builds on the exact preceding full Google People API signup release; the PMwaypoint design concept was not merged into the application. No existing routes, credentials, membership budgets, article records, comment data, cover generation or scheduling policy have been removed.

The preceding default visual setting was misleading: its stored value was `always`, but the writer prompt explicitly permitted a story with no body visuals. The previous presentation normalizer also automatically reinstated summary, hero and takeaways. The new implementation fixes both.

### Newsroom → Backend Setup → Editorial quality, visuals & token optimizer
- **Always include a visual (recommended):** The writer must include at least one useful, article-specific body visual. It chooses different formats and positions depending on the story. Examples: a comparison table, genuine step sequence, relationship map, practical checklist, source-grounded statistic, bar chart, line chart or pie chart. No fixed table-plus-flowchart pairing. Additional visuals depend on usefulness.
- **Only with real figures:** preserves the prior data-only behavior; visuals are optional and need supplied numerical evidence.
- **Off:** preserves the prior restriction on tables, charts, diagrams and statistical highlights.

The runtime instruction applies even if a custom published AI prompt contains earlier layout wording. An existing custom prompt is never overwritten. A stock, exact selected v7 prompt is upgraded additively to v8 on migration. The selected provider, credential, price, budgets, retry/time limits and editorial screening remain centralized.

When an otherwise valid writer response omits visuals in the default mode, the server adds a qualitative visual from exact existing article headings (process if expressible as the article's own stated sequence, otherwise a roadmap) or existing key points. It does not request another paid generation merely for that omission or fabricate statistics. When a proposed visual is malformed or unsupported, normal bounded existing validation/retry/review applies. If no safe body visual is possible, the paid draft is kept in editorial review rather than silently auto-published. An authorized editor may explicitly approve an exception after review. Numeric visuals still require figures from supplied sources; this is a numerical evidence screen, not independent semantic fact checking.

### AI-arranged details page
When enabled, the AI chooses the layout and which optional editorial blocks appear: summary, hero, takeaways, contents and exact-body highlight. It can omit all of these, use a subset, and order the selected blocks freely. The actual article body is required once so the content cannot disappear. All section headings and body visual blocks are authored individually in Markdown. The title, author and editorial disclosure, source transparency, reader controls and existing interaction/access logic remain part of the site. This is not permission for unrestricted scripts or arbitrary widget HTML. Metadata such as summary and takeaways remains available for catalogue/SEO/editor use even when omitted on the public page.
When AI-arranged details is off, the existing conventional standard arrangement remains available. Previously published articles keep their stored layout; no bulk rewrite or re-publication occurs. For an existing article, edit the saved draft and preview it before explicit republishing.

## Deployment
1. Merge this release into the current local project without discarding newer independent changes. Preserve production .env, database and media.
2. Deploy matching source, client and SSR assets using the normal verified release process and backup.
3. Run `php artisan migrate --force` for the additive stock prompt v8 revision; it never overwrites a custom prompt. Clear/rebuild config and route caches, and restart the existing queue workers according to your deployment guide.
4. Verify Newsroom backend setup is using **Always include a visual** and **AI-arranged details page** enabled. Generate a new test draft first, inspect the actual visuals and evidence, then approve it.
5. For a qualitative guide (e.g. uncertain project decisions), expect meaningful steps or comparisons rather than fabricated percentages. For a sourced numerical story, check chart labels, units, time periods and original sources.

Tests use simulated providers and synthetic article fixtures; no live AI requests or production changes were made. Test evidence is under docs/qa/newsroom-visuals-dec27.

## Verified QA
- 76 focused Newsletter tests passed (1,135 assertions).
- Full PHP comparison: 1,198 / 1,250 passed; 42 failures, 4 errors, 6 skips exactly match the prior archive. No new nonpassing test identities.
- Matched JavaScript regression: 1,168 / 1,569 passed, 401 inherited failures, no new identities.
- TypeScript, both client and SSR production builds, and six compiled Laravel browser observations at 390 and 1440 pixels passed.
