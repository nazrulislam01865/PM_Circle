# 04 — Step-by-Step Claude Code Execution, Testing and QA Gates

## Operating rule

Use the phases in order. Each phase has an entry check, work boundary and exit evidence. Do not skip a failed gate. No broad implementation prompt should override the source hierarchy in `CLAUDE.md` or the master specification.

The safest workflow is one Claude Code session per phase. Claude may execute the phases sequentially in one session only if it completes and records each gate before starting the next phase.

---

## Phase 0 — Baseline and discovery (no source-code edits)

### Terminal

```bash
cd /Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle
git status --short
git diff --stat
claude
```

Use the actual repository path if it differs. Keep the working tree exactly as found; do not stage, stash or discard existing changes.

### Paste into Claude Code

```text
Read CLAUDE.md, AGENTS.md and every file in docs/frontend-redesign/ in the documented order. Inspect all four reference PNGs. Audit the LIVE working tree, not just the archived snapshot.

PHASE 0 ONLY. Do not edit application source, routes, migrations, CSS, package files or configuration. Verify every route -> controller -> query/service -> Inertia props -> React page -> component -> CSS chain for Home, Daily Challenge, /newsroom News & Insights and Community. Inspect auth/guest/member layout behavior and relevant tests.

Create:
1) docs/frontend-redesign/PROJECT_AUDIT.md
2) docs/frontend-redesign/PAGE_COVERAGE_MATRIX.md

Record exact files, data fields, route names, permissions, reusable components, styles, tests, missing assets/fonts, current implementation gaps, schema/API gaps and global CSS blast radius. Confirm the active /newsroom vs retired /insights distinction and the existing newsletter issue store. Inspect whether classification fields (content type, primary/secondary topic IDs, geography IDs) already exist end-to-end; do not assume they do.

Report any conflict between the live branch and the archive/spec. End with a prioritized change plan and test baseline. Do not proceed to Phase 1 in this run.
```

### Exit gate

- Audit and page coverage matrix exist.
- Every visible screenshot/spec requirement has a target component/file and data/action owner.
- No source code changed.
- All material blockers are listed, especially font assets, Newsroom classification and any existing route drift.

---

## Phase 1 — Shared design system and shell

### Paste into the same Claude Code session or start `claude` again

```text
Read the completed PROJECT_AUDIT.md and PAGE_COVERAGE_MATRIX.md plus the shared-system specification. Execute PHASE 1 ONLY.

Implement the approved PMwaypoint tokens, typography loading (Space Grotesk + Bengali fallback), shared page container, shared public header/navigation, mobile bottom navigation and footer treatment needed by the four target pages. Use the master spec palette and type exactly. Audit token consumers first. Do not blindly remap the legacy global --blue/--font-ui aliases if that affects unrelated modules; scope the new canonical tokens safely while keeping one coherent visual system across these four pages and their shared shell.

Keep the existing Laravel/Inertia architecture, member/guest navigation switching, centralized route registry, applicationUrl()/Wayfinder and access policies. Use the approved nav: Home, Daily Challenge, News & Insights, Community, Explore. Keep future features under Explore as coming soon. Do not add Courses or AI as separate top-level items if that conflicts with CN-00.

Do not redesign the four page bodies in this phase. Do not alter admin, auth, billing, course, profile or newsletter-generation screens. Add/adjust focused tests for shell behavior. Run relevant checks and capture before/after screenshots of any shared component whose global appearance changes. Record changed files and unrelated-route impact.
```

### Exit gate

- All four target routes share the same approved typography, palette and shell.
- Desktop/mobile nav follows CN-00 and does not overlap page content.
- Guest/member shell switching, account/search/saved/notifications and route prefix behavior remain correct.
- Unrelated modules do not regress; all affected shell tests pass.

---

## Phase 2 — Home page

### Paste into Claude Code

```text
Read the Home section in 03_FOUR_PAGE_DESIGN_SPECS.md and CN-01/AC-03 in the master specification. Execute PHASE 2 ONLY: Home page.

Recompose resources/js/pages/public/Home.tsx to the exact approved section order: mixed human hero; compact real activity summary; violet/mint Daily Brain Gym bento and three growth steps; News & Insights editorial preview; Grow together community preview; three everyday-habit cards; 2x2 coming-soon growth feature previews; final CTA; shared footer.

Use existing verified homepage props, content visibility configuration, current posts/members, challenge and newsroom records, approved assets and reusable components. Do not invent counts, people, metrics, images, dates or feature availability. Preserve guest/member behavior, reward/offer behavior, cache behavior and admin preview. Reuse/refactor existing Home V2 components rather than creating a parallel page system.

Match reference/home-page-reference.png for hierarchy, aligned widths, image placement, card density, section rhythm and CTA. Do not add unapproved sections. Ensure the News & Insights action goes to the active /newsroom page. Implement responsive order. Run Home-specific regression tests plus type/check/build. Capture desktop and mobile screenshots and log each visual delta. Stop after Home is complete.
```

### Exit gate

- Exact section order and visual hierarchy implemented.
- CTAs resolve to the correct active routes.
- No fake metrics/assets/people; member and guest access verified.
- Home regression and screenshot comparison pass.

---

## Phase 3 — Daily Challenge library

### Paste into Claude Code

```text
Read the Daily Challenge section in 03_FOUR_PAGE_DESIGN_SPECS.md and CN-02/AC-04 in the master specification. Execute PHASE 3 ONLY: /daily-challenge list page.

Recompose resources/js/pages/scenarios/Index.tsx to the reference: Daily Challenge intro; Today's challenge violet feature plus mint five-minute cue; seven-day week strip; compact private progress summary; Challenge library; exactly three primary tabs (All Challenges, My Activity, Saved); search/topic/difficulty/status/date/sort/grid-list filters; 3/2/1 responsive cards; pagination/load more; shared footer.

Reuse current scenario queries, filters, bookmark hook, card, image and route contracts wherever possible. Inspect whether calendar dates and progress metrics are available from verified backend data. If absent, implement a minimal server-backed projection from existing scenarios/responses without inventing cadence, scores or streaks. Guest must never receive private activity. Preserve detail, submission, evaluation, discussion, saved and back-navigation behavior. Do not introduce duplicate challenge data or a second calendar source.

Match reference/daily-challenge-reference.png at desktop and mobile widths. Run scenario list/detail/submission/access regressions, types, lint/check and build. Capture screenshots and report exact deltas. Stop after the list page is complete.
```

### Exit gate

- Featured scenario, week strip and real progress work.
- Three tabs and all filters work together.
- Existing scenario detail and submission flows remain unchanged.
- Guest/member privacy checks and responsive screenshot comparison pass.

---

## Phase 4 — News & Insights / active Newsroom listing

### Paste into Claude Code

```text
Read the News & Insights section in 03_FOUR_PAGE_DESIGN_SPECS.md and CN-04/AC-07 in the master specification. Execute PHASE 4 ONLY: the public /newsroom listing in resources/js/pages/newsletter/Index.tsx.

Keep the technical /newsroom route and NewsletterController/newsletter_issues pipeline. Use the visible title/navigation label News & Insights. Do not reactivate /insights, merge trend_reports with newsletter_issues, or redesign admin Newsletter Studio. Preserve detail, bookmarks, comments, reactions, source references and publishing/review workflow.

Implement: page title/subtitle; prominent truthful AI-assistance disclosure; search + separate type/topic/geography filters; Latest stories/Saved; 60:40 lead/supporting story layout; compact three-link Daily Brief; responsive 3/2/1 latest story grid with 16:10 image and required metadata; pagination/load more; related Daily Challenge CTA.

Before calling filters functional, inspect the LIVE schema and end-to-end newsletter generation/review/publish contract. If content_type, primary_topic_id, secondary_topic_ids and geography_ids are missing, make the smallest backward-compatible enhancement supported by the approved master spec and carry it through AI generation, admin review, persistence, public serialization and server-side filtering. Do not reinterpret kind/category/tags without proof. Do not guess geography or assign Global as a fallback. Preserve existing records and verify rollback/data compatibility. If backend scope or evidence blocks this safely, keep controls truthful and document the exact blocker instead of faking data.

Match reference/news-insights-reference.png for the lead/support composition, editorial strip, card layout and spacing. Do not copy the screenshot's obsolete heading if it conflicts with the approved News & Insights label. Verify route navigation and saved state. Run newsletter/engagement/access tests plus regression/type/check/build, capture screenshots and report deltas. Stop after the listing is complete.
```

### Exit gate

- Correct active `/newsroom` page redesigned; `/insights` remains in existing retired state.
- Editorial disclosure and layout match approved hierarchy.
- Filters are server-backed and classification validated, or a precise blocker is documented; no inert/fake controls.
- Newsletter article detail and engagement workflows remain functional.

---

## Phase 5 — Community feed

### Paste into Claude Code

```text
Read the Community section in 03_FOUR_PAGE_DESIGN_SPECS.md and CN-06/AC-09/AC-10 in the master specification. Execute PHASE 5 ONLY: /community feed.

Recompose resources/js/pages/community/Feed.tsx to the reference: compact Grow together heading and intro; compact modal composer launcher; primary tabs For you, Latest, Following; search/type/topic/sort row; approximately 70:30 feed/sidebar. Post cards must show verified author/context/time, type/topic, title/body and Like, Clap, comment, Save and Share actions. Sidebars in order: profile/My Growth; Conversation in focus; Popular topics; People to follow; Today's challenge; News & Insights. Use only real/allowed data.

Reuse the current feed query, virtualization, tabs/scope state, composer, PostCard action components, sidebar data and moderation/interaction hooks. Do not duplicate composer or engagement systems. Keep other current private/moderation scopes reachable where required without changing the three visible primary tabs. Preserve member/guest behavior, anonymous identity protection, verification, posting restrictions, attachment rules, moderation, reporting, ownership and server authorization. Like/Clap must remain mutually exclusive and synchronized.

Match reference/community-reference.png for feed density, column proportions, card rhythm and sidebar arrangement. On mobile, stack the sidebar after the feed and ensure actions do not overflow. Run community feed/composer/reaction/anonymity/moderation/access regressions, type/check/build, and screenshot comparison. Stop after Community is complete.
```

### Exit gate

- Composer and feed actions work using existing server contracts.
- Like/Clap exclusivity and count synchronization verified.
- Anonymous and private data do not leak.
- Sidebars and mobile stacking match the reference.

---

## Phase 6 — Integrated regression and release QA

### Paste into Claude Code

```text
Read all project redesign documents and the completed audit/coverage matrix. Execute PHASE 6 ONLY: integrated final QA and fixes across the four redesigned pages. Do not add new design scope.

Run the QA matrix in 04_EXECUTION_AND_QA_GATES.md for all four routes and guest/member states. Run the relevant existing regression tests, npm check, TypeScript, production build, PHP lint/type checks for touched backend files and route checks. Test keyboard/focus, dialogs, filters, pagination, bookmarks, navigation, error/empty/loading states, permissions, anonymous identity, responsive overflow and console/network errors.

Capture full-page screenshots at desktop 1440px and 1280px, tablet 768px and mobile 390px (also inspect 320px). Compare each with its supplied reference. Record viewport, persona, route, test command, pass/fail and image path. Fix measurable visual/function gaps before sign-off. Do not claim “pixel perfect” if font/image assets, viewport assumptions or browser differences prevent that conclusion. Do not stage or commit changes.

Create docs/frontend-redesign/FINAL_QA_REPORT.md with changed files, route checks, test evidence, screenshot deltas, access/privacy checks, unresolved assets/data gaps and explicit confirmation about unchanged legacy /insights and admin Newsletter Studio.
```

---

## Final QA matrix

### Viewports

| Class | Widths to test | Expected layout |
|---|---|---|
| Narrow mobile | 320px, 360px | Single column; no clipped controls or horizontal overflow |
| Standard mobile | 390px | Correct mobile shell and content rhythm |
| Tablet | 768px | Two-column card grids where specified; editorial/sidebar stacks safely |
| Small desktop | 1024px | Desktop navigation and balanced columns without compression |
| Desktop | 1280px, 1440px | Full approved composition and aligned content rail |

### User states

- Guest: public reads only; no private activity, saves, member follow/comment/submit access unless explicitly allowed by the existing route policy.
- Onboarded active member: personal progress, saved content and participation actions only for the owner; follow/comment/create actions respect verification/entitlement.
- Admin preview: public preview must not inherit member-only identity or bypass access controls.
- Anonymous author: public identity remains neutral; no profile URL, avatar, identity metadata or notification leakage.

### Functional checks

- Header active item, Explore, search, saved, notification and account controls.
- Internal links with and without `/home` application prefix.
- Home section CTAs and real previews.
- Daily Challenge date navigation, filters, tabs, card detail, bookmark and private progress.
- News & Insights search/type/topic/geography filters, Latest/Saved, card detail, bookmark, source metadata and comments/reactions.
- Community composer validation, attachment if supported, anonymity, publish/review state, tabs, filters, Like/Clap exclusivity, comments, save/share/follow/report and pagination.
- Loading, empty, error, pending/rejected and unavailable states.
- Back navigation preserves sensible query/filter/scroll context.

### Engineering checks

Run from repository root (only run database migrations if a reviewed migration is actually required):

```bash
npm run check
npm run types:check
npm run build
php artisan route:list --path=daily-challenge
php artisan route:list --path=newsroom
php artisan route:list --path=community
php artisan route:list --path=insights
```

Run relevant focused regression tests first, then the full suite where the project's runtime/database configuration allows it. Likely test targets in the supplied archive include:

- Home: `tests/Regression/publicHomepageV2.test.mjs`, `publicHomeScreenshotParity.test.mjs`, `publicHomeLayoutCentralization.test.mjs`, `tests/Feature/Navigation/HomeNavigationTest.php`, `HomepageCacheTest.php`.
- Daily Challenge: `scenarioLibraryPrototype.test.mjs`, `scenarioMemberLayout.test.mjs`, `dailyChallengeActionAlignment.test.mjs`, `scenarioDetailResponseVisibility.test.mjs`, `ScenarioSavedLibraryTest.php`.
- Newsroom/News & Insights: `trendsListPrototype.test.mjs` only for legacy compatibility where relevant; newsletter feature/engagement tests and any existing `newsletter`/`newsroom` regression tests discovered during Phase 0. Do not assume a Trends test validates the newsletter store.
- Community: `communityAndDailyNavigation.test.mjs`, `communityComposerReuse.test.mjs`, `communityFeedGuideTypography.test.mjs`, `CommunityComposerTest.php`, `PersonalFeedScopesTest.php`, `EngagementImplementationTest.php`, `CommunityReportWorkflowTest.php`.

Only run tests whose names/files exist in the live branch. Use the exact test paths discovered in Phase 0. Also run `vendor/bin/pint --test` (or the project's configured PHP formatting check) on changed PHP files and inspect `git diff --check`.

### Screenshot comparison protocol

For each of the four references:

1. Capture the target route at a documented viewport and persona.
2. Compare page container alignment, section order, vertical rhythm, column ratios, image aspect ratios, card count/density, typography, label placement, controls, footer and overall visual balance.
3. Use side-by-side or 50% overlay comparison where available. Do not use the reference screenshot as a background image in the app.
4. Record each mismatch with severity: blocker (wrong page/route/section/order/function), major (wrong layout/column/density/typography), minor (small spacing/icon/metadata delta).
5. Fix blockers and major deltas before minor polish. Re-capture after fixes.
6. Report browser, viewport, persona and capture path. Do not claim exact pixel parity when source image assets/fonts or viewport are not equivalent.

## Definition of done

All four page sections follow the approved source order, visible hierarchy and responsive composition. All visible controls work or show a documented truthful unavailable state. All existing business workflows and access/privacy rules remain intact. No unrelated modules regress. Checks pass, screenshot comparison is recorded, and `FINAL_QA_REPORT.md` lists exact evidence and unresolved items. No phase is complete based only on visual appearance or build success.
