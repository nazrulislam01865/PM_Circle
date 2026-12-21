# Revised Home QA · growth prototype

[Reference](https://pmwaypoint-growth-prototype.md-islam-aminul.chatgpt.site/#home) · [Desktop capture](qa-home/growth-1680.png) · [Mobile capture](qa-home/growth-390.png)

The user's new full-page screenshot and prototype supersede the original CN-01 composition below. Only Home was recomposed. Guest Chrome on the production bundle, logical / mounted at /home. Desktop 1680 × 900, mobile 390 × 900. Compared the entire page at both widths. No broken images or horizontal overflow at 320, 360, 390, 768, 1024, 1051, 1100, 1280, 1440 or 1680. At 1680, the header is 77px tall, hero 516px and activity strip 67px. The hero, header and closing CTA span 1208px. The main sections span 1280px.

## Acceptance and differences
- Restored the template wordmark, primary options, role badge, portrait with two floating previews, aggregate counts and challenge photography. Used original supplied artwork for the résumé comparison, interview question and community banner. HomePractice.tsx holds the career and course sections. News prefers the published cover over the template fallback.
- Verified mobile More, Explore platform, coaching disclosure, demo course dialog and guest article save prompt. All checked root-relative Home body links used /home. Role switching and the prototype moderation and AI simulation panel are excluded. Authentication, membership and authorization remain server controlled.
- Major functional difference. Local admin settings disable the catalog, interview module and exams. The local demo shows three explicitly labelled examples from the supplied course template with preview dialogs. No enrollment, mock production records or release dates. The interview CTA points to the sample question while blocked. Simulator remains Coming soon.
- Visual differences. The live challenge has a longer title and a 10-minute duration. Real article metadata, artwork, post content, supported reactions, counts and managed footer links differ. No fabricated geography, activity, identities or social actions. The legacy composer and resources remain in a disclosure. One simulator preview, everyday habits and the Join and Compare plans CTA follow the new order. No exact pixel match claimed.
- Admin preview, member redirects and anonymity checked in PHP. No authenticated browser session or end-to-end paid workflow was tested.

## Verification
- Production build, TypeScript, PHP Pint for both changed PHP files and git diff --check passed. Build warnings include bundle size and legacy image URLs resolved at runtime.
- HomeRedesignTest passed 34 assertions including content release and activity counts. Targeted PHP group 10 passed of 11. The same HomepageCacheTest course slug assertion failed at line 84. Full PHP run before final stock-copy adjustments, 810 passed, 74 failed, 3 errors, 6 skipped, 2 risky. Focused PHP group rerun after those adjustments.
- Final node --test tests/Regression/*.test.mjs matched the earlier 1,146 passing and 332 failing tests with no additional failing names. Updated composition test for the new order and logo-only assertion for the conditional Home wordmark. npm run check still reported 1,105 files with formatting issues. Repository-wide QA remains open.

---

## Archived initial implementation

# Home delivery · 21 December 2026

Implemented at GET / on baseline 35e8b73. QA remains open. No work on other page bodies.

## Scope and acceptance

- Shared guest header in components/home/v2/HomeHeader.tsx for the four target paths only. Reused search, Brand, dropdown, auth switch, applicationUrl and managed footer. Added mobile navigation. resources/css/app.css imports pmw.css with scoped styling and locally licensed OFL fonts under resources/fonts/pmw.
- pages/public/Home.tsx uses the approved headline, configured hero copy and first permitted primary action, Explore anchor, human visual and public previews. The former slide rotation and secondary action are replaced by the fixed CN-01 hero. Activity uses the current preview list, never site totals. Configured quick links remain.
- PublicSite/HomeController.php supplies an open released challenge and up to four published newsletter issues. No draft or response data. The dedicated feature test covers release status, expiry and disabled Newsroom. No legacy Insights query. The lead and supporting cards use /newsroom/{slug}. Categories are text because the listing has no category filter.
- Violet scenario and mint effort cue, three steps, editorial cards, Grow together, three habits, four preview tiles, managed join CTA and one footer render in order. HomeCommunity.tsx retains the existing gated composer, PostCardV2, member projections, demo rules and resources. Home limits live posts to two.
- CN-01 takes precedence over the screenshot and the initial C3 plan. Noninteractive Coming soon tiles follow section switches. Existing tools and configured events remain in disclosures when their routes are permitted. Existing offer flow and workspace are retained. The labels can conflict with currently available resources.
- Active and incomplete members redirect as before. Admin preview and anonymous author protection tested on the server. No signed-in browser capture. Search, offer, all CTA destinations, keyboard operation and prefixed deployment were not exhaustively exercised.

## Chrome comparison

Guest Chrome, local production build, launch gate disabled only in the preview process. [1440 × 900](qa-home/verified1440.png) and [390 × 900](qa-home/verified390.png) full-page captures compared visually to [the reference](reference/home-page-reference.png). Original and shell-only captures in /tmp/pmqa/before{1440,390}.png and shell{1440,390}.png are temporary. No document overflow at widths 320, 360, 390, 768, 1024, 1280 or 1440. Mobile More opened, both fonts loaded, no broken images. Other target routes returned 200 with one shared header and 1440px document width at desktop.

- Major reference differences by design. CN-01 replaces standalone careers/course bands with the later 2×2 grid. Managed composer and resources make Community taller. Mobile stacks the teaser cards below the photo. Existing brand and footer content differ.
- Major asset difference. Approved group photos replace the portrait and conversation photography. No challenge cover was supplied for the live record, so the violet feature uses a stable icon placeholder. No invented images or articles.
- Minor differences. Real challenge duration is 10 minutes. The open record is not labelled today. Typography, gutter width, metadata, quick links and icons differ from the raster. No pixel parity claim.

## Checks

- npm run build passed with bundle warnings. npm run types:check, vendor/bin/pint --test on both changed PHP files and git diff --check passed.
- npm run check failed on 1,105 formatting issues across files compared with 1,104 files documented before. No blanket format applied.
- node --test tests/Regression/*.test.mjs finished with 1,146 passed and 332 failed, matching documented totals. Updated contradictory old composition assertions in homeTrendsBanner, homepageFullControl, publicFullWidthHomepage and publicHomepageV2. The four changed test files still include baseline legacy Trends, footer and search failures.
- HomeRedesignTest passed 26 assertions. HomeNavigationTest, HomepageOptimizationTest and the anonymous author roster check passed 9 tests. HomepageCacheTest passed its warm budget after correction but failed the pre-existing courses.0.slug assertion at line 84.
- Full php vendor/bin/phpunit exhausted 128 MB. php -d memory_limit=1G vendor/bin/phpunit completed 893 tests with 810 passed, 74 failed, 3 errors and 6 skipped, with 2 risky reported. Failure and error counts match the audit. Counts alone do not prove identical failure lists.
