# 01 — Discovery, Existing-Project Audit and Implementation Plan

## 1. Objective

Establish the actual implementation surface before editing. The archived project already has functioning Home, Scenario, Newsletter and Community backends. The task is a controlled redesign and integration, not a greenfield rebuild.

## 2. Live-project discovery — mandatory, no source edits

Claude must inspect the live branch and create `docs/frontend-redesign/PROJECT_AUDIT.md` and `docs/frontend-redesign/PAGE_COVERAGE_MATRIX.md` before coding. Include exact file paths, route names, controller methods, Inertia page names, props, data sources, relevant components, CSS imports, permissions and tests.

Run and inspect:

```bash
git status --short
git diff --stat
git diff --name-only
cat package.json
cat composer.json
sed -n '1,220p' routes/web.php
sed -n '235,330p' routes/application.php
find resources/js/pages -maxdepth 3 -type f | sort
find resources/js/components/home resources/js/components/scenarios resources/js/components/community resources/js/components/trends -maxdepth 3 -type f | sort
find resources/css -maxdepth 1 -type f | sort
```

Then follow each target route from route definition → controller → query/service → Inertia props → page → child component → stylesheet. Inspect authorization middleware and guest/member layout branching. Inspect actual migration/schema and existing test coverage. Do not infer the production schema from TypeScript alone.

## 3. Verified archive baseline

These facts were observed in `Archive 2.zip`; verify before implementation in case the live branch has moved.

### Stack and application architecture

- Laravel backend; Inertia Laravel 3; React 19; TypeScript 5.7; Vite Plus/Vite; Tailwind CSS 4 and Radix UI packages.
- React page resolution is centralized in `resources/js/app.tsx` using `import.meta.glob('./pages/**/*.tsx')`.
- Public/member presentation is centralized in `resources/js/layouts/pm/PublicLayout.tsx`. It dynamically selects the member public layout for authenticated, onboarded members and the public header for guests/admin preview.
- `applicationUrl()` in `resources/js/lib/application-url.ts` handles the optional `/home` prefix and URL mapping. Use it for string-based navigation when named Wayfinder routes are not available.
- The app has a substantial pre-existing component and CSS library. Do not replace it with a new stack or introduce another router.

### Route-to-page map

| Experience | Route in archive | Controller / route behavior | Inertia page |
|---|---|---|---|
| Home | `GET /` | `PublicSite\HomeController@index` | `public/Home` |
| Daily Challenge library | `GET /daily-challenge` | `Scenario\ScenarioController@index`, module access middleware | `scenarios/Index` |
| Daily Challenge detail | `GET /scenarios/{scenario:slug}` | Same controller `show` | `scenarios/Show` |
| News & Insights public listing | `GET /newsroom` | `PublicSite\NewsletterController@index`, `newsletter.enabled`, trends entitlement | `newsletter/Index` |
| News & Insights detail | `GET /newsroom/{slug}` | `PublicSite\NewsletterController@show` | `newsletter/Show` |
| Community feed | `GET /community` | `Community\PostController@index`, module access middleware | `community/Feed` |
| Community post detail | `GET /posts/{post}` | `Community\PostController@show` | `community/PostShow` |
| Legacy Insights listing | `GET /insights` | `ContentPagesController@trends`; route comment says retired in favour of Newsroom and is guarded by `EnsureInsightsEnabled` | `trends/Index` |

Preserve the app's application prefix behavior. The route file comment notes that the browser application may be mounted under `/home`; do not hardcode `/home` or assume root deployment.

### Existing page/component starting points

| Page | Existing starting points to inspect/reuse |
|---|---|
| Home | `resources/js/pages/public/Home.tsx`; `components/home/v2/HomeHero.tsx`, `HomeCommunity.tsx`, `HomeTrends.tsx`, `HomeLearning.tsx`, `HomeEvents.tsx`, `HomeAiResume.tsx`, `HomeUi.tsx`; `PublicLayout.tsx` |
| Daily Challenge | `resources/js/pages/scenarios/Index.tsx`; `components/scenarios/ScenarioLibraryCard.tsx`, `ScenarioLibraryFilters.tsx`, `ScenarioImage.tsx`, `ScenarioPublicationMeta.tsx`; challenge hooks and existing detail page |
| News & Insights | `resources/js/pages/newsletter/Index.tsx`; `NewsletterController`; `newsletter_issues`; `pm-newsletter.css`; shared engagement service/actions and `newsletter/Show.tsx` |
| Community | `resources/js/pages/community/Feed.tsx`; `PostCard.tsx`, `PostCardV2.tsx`, `VirtualizedFeed.tsx`, `FeedScopeTabs.tsx`, `DashboardComposer`, `GuestDiscussionComposer`, `PostSidebar.tsx`, existing moderation and interaction hooks |

### Important existing behavior to preserve

- Home controller sends `content`, `posts`, `members`, course previews, events, demo flag and reward data. Do not invent replacement metrics or bypass the homepage content/visibility configuration.
- Daily Challenge has existing pagination/filter state, saved/participation views, detail links, bookmark/reaction behavior, eligibility checks and member shell behavior. Preserve server-side filtering and ownership.
- Newsroom uses `newsletter_issues`, a separate newsletter pipeline and issue-specific engagement store. `NewsletterController@index` currently returns paginated issues with `slug`, `title`, `summary`, `category`, `published_at`, `cover`, `hero_alt` and `tags`. Bookmarking and article detail/comments/reactions already exist. Preserve them.
- Community has an existing paginated/virtualized feed architecture, guest/member composition, moderation restrictions, anonymity handling, reactions, bookmarks, comments, follows and sidebar data. Recompose rather than replacing these flows.
- Public/member shell differences are intentional. A guest screenshot must not be forced onto the authenticated member navigation if the master spec requires a member shell variant.

## 4. Known mismatches and risks found in the archive

These are audit prompts, not permission to make assumptions. Confirm whether each remains true in the live branch.

### Home

The current `public/Home.tsx` composes legacy V2 sections in this order: hero, quick links, certification, courses, community, AI practice, resume, trends, events and join. The approved Home page has a different ordered growth journey: mixed human hero → compact activity summary → Daily Brain Gym → News & Insights → Grow together → everyday habit → more ways to grow/coming soon → final CTA → footer. Do not simply restyle the old section order; recompose the page to the approved order while retaining useful data/services and homepage visibility settings.

### Daily Challenge

The current `scenarios/Index.tsx` uses a scenario-library presentation and tabs such as All scenarios, Open discussions, Most discussed, My participation and Saved scenarios. The approved library uses All Challenges, My Activity and Saved, preceded by a featured daily scenario, five-minute cue, weekly calendar and compact personal progress summary. Map existing service data into the approved design. Do not fabricate weekly completion, scores, streaks or availability.

### News & Insights / active Newsroom

The supplied page screenshot is the active editorial listing at `/newsroom`, not the retired `/insights` page. The current `newsletter/Index.tsx` renders one lead issue, a generic “More articles” grid, Latest/Saved and pagination. The approved target requires a search/filter row, separate type/topic/geography filters, latest/saved tabs, a 60:40 lead/supporting-story composition, a compact three-link Daily Brief, three-column latest article cards, load-more/pagination behavior and a related Daily Challenge CTA. The screenshot provides additional visual guidance for the lead/supporting and editorial strip proportions.

The archived `newsletter_issues` migration includes `kind`, `category`, `title`, `summary`, sources, publication metadata and later-added `tags`; the public index projection exposes `category` and `tags`. It does not show explicit `content_type`, controlled `primary_topic`/secondary topic IDs, or geography IDs. Do not pretend that `kind` means content type or that arbitrary tags are controlled taxonomy. Verify the live schema and admin generation/review pipeline. If fields are still missing, record this as a data-contract gap and implement the smallest backward-compatible enhancement needed by CN-04; carry the classification through AI output, admin review, persistence, public serialization and filters. Do not infer unsupported geography or assign Global as a fallback.

### Community

The current feed already has substantial real interaction and moderation infrastructure. The approved page uses a compact intro/composer, exactly three primary feed views (For you, Latest, Following), concise search/type/topic/sort filters, ~70:30 feed/sidebar proportions and the screenshot's contextual sidebars. Do not remove existing saved/private moderation or policy capabilities. Keep them accessible through the appropriate member workspace/secondary affordance without cluttering the three primary tabs.

### Brand implementation conflict

The archived HTML guideline and existing central CSS tokens are older Inter/blue values. The uploaded Master Specification V1.0 approves Space Grotesk and Violet/Mint/Deep Ink. Audit all token consumers and all page stylesheet imports. Implement one approved visual system across these four target pages and their shared header/footer, but avoid changing unrelated modules through a blind global token replacement. Confirm that licensed/approved Space Grotesk font assets exist; the archive did not contain local `.woff`, `.woff2`, `.ttf` or `.otf` files.

## 5. Required audit deliverables

Before source edits, create:

### `PROJECT_AUDIT.md`

- Git/worktree baseline and branch state
- Route/controller/page map
- Component and CSS dependency map
- Current payload/data model for each page
- Authentication/guest/member/admin behavior
- Existing tests and current command results
- Required assets/fonts and missing assets
- Risk list, including global CSS blast radius
- Data-contract gaps and recommended minimal fixes

### `PAGE_COVERAGE_MATRIX.md`

One row for every visible reference element and every required interaction. Columns: page, reference element/requirement, current implementation, target component/file, data source/action, test, status (present/partial/missing/blocked). Do not start phase 1 until every row has an owner.

## 6. Implementation order

1. Baseline and audit only.
2. Shared brand tokens, font loading, shell and navigation.
3. Home page composition.
4. Daily Challenge library composition and calendar/progress data.
5. News & Insights active `/newsroom` listing plus required classification data contract.
6. Community feed composition and sidebar.
7. Cross-page integration, responsive polish and QA.

Keep the implementation in the existing frontend/backend patterns. Do not introduce duplicate stores, routes or shared interaction systems.
