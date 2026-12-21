# 03 — Approved Page-by-Page Design and Functional Specifications

This document covers the four requested public pages only. Follow the exact section order and visible hierarchy. Keep existing data/services/authorization. Use the corresponding screenshot in `reference/` throughout implementation and visual QA.

---

## A. Home — `/`

**Current page:** `resources/js/pages/public/Home.tsx` (`public/Home`)  
**Controller:** `PublicSite\HomeController@index`  
**Visual reference:** `reference/home-page-reference.png`  
**Approved master requirements:** CN-01 and AC-03.

### Required section order

1. Shared global header.
2. **Mixed hero:** left-aligned “Get better. Every day.” message, concise supporting line and primary/secondary actions; right side human portrait/approved placeholder with a soft supporting visual. Include today's challenge card and one latest News & Insights item with two or three small member avatars beside the editorial teaser. The first visible screen must immediately communicate the user benefit.
3. **Today on PMwaypoint:** compact activity summary only. Use real, verified signals; omit missing metrics rather than fabricate totals.
4. **Your daily brain gym:** violet current-scenario feature on the left and mint five-minute practice cue on the right; scenario-specific image/placeholder; one clear challenge CTA. Follow with three compact steps/cards: think/respond, feedback, improve. Keep this focused and avoid a second oversized marketing banner.
5. **News & Insights:** editorial lead story with image and metadata plus compact supporting stories. The article links must resolve to the active `/newsroom` listing/detail routes. Use actual published records.
6. **Grow together:** human/community feature image and meaningful community posts. Preview a small number of public posts; do not clone the entire feed. Use existing anonymity and visibility projections.
7. **The everyday habit:** three understated habit cards for reading something new, thinking through a challenge and learning from others. Do not imply artificial streak pressure or guaranteed outcomes.
8. **More ways to grow:** 2×2 larger preview cards for Exam Simulator, AI Resume Assistant, AI Interview Preparation and AI-assisted Courses. Mark each “Coming soon” where it is not genuinely active; no fake launch dates or unavailable journeys.
9. **Final concise CTA** and shared footer.

### Visual/interaction requirements

- Hero is airy and human-centered; no giant feature catalog or AI-first marketing banner.
- Match the reference's alternating white/soft-lavender section rhythm, restrained violet/mint accents and aligned content width.
- Preserve mobile reading order: copy/actions first, then hero visual, then sections in the same order.
- Every CTA must use a verified route and the correct guest/member access behavior.
- Preserve current homepage content configuration, PageVisibility, reward/offer behavior, demo-mode rules, cached data and real community/member projections. Do not delete configuration-driven sections merely because a section is not visible in one screenshot state; map them into the approved structure or document the conflict.
- Replace the old component order only after the data mapping is understood. Reuse `HomeHero`, `HomeCommunity`, `HomeTrends`, `HomeLearning`, `HomeEvents`, `HomeAiResume` and their child components where appropriate; refactor/recompose where their old layout conflicts with CN-01.

### Home acceptance checklist

- Hero includes benefit, action and human visual; no unsupported statistics.
- Today summary uses real data only.
- Daily Brain Gym has the two-part feature and three compact growth actions.
- News & Insights preview links to the correct active public route.
- Community preview respects anonymity/privacy and has working interactions or clear sign-in prompts.
- Everyday habit, 2×2 coming-soon previews and final CTA appear in the approved order.
- Guest and authenticated-member shells remain correct; footer is not duplicated.

---

## B. Daily Challenge library — `/daily-challenge`

**Current page:** `resources/js/pages/scenarios/Index.tsx` (`scenarios/Index`)  
**Controller:** `Scenario\ScenarioController@index`  
**Visual reference:** `reference/daily-challenge-reference.png`  
**Approved master requirements:** CN-02 and AC-04.

### Required section order

1. Shared global header.
2. Small Daily Brain Gym label where appropriate, page title **Daily Challenge**, and concise explanation (“Exercise your thinking, one real professional situation at a time.”).
3. **Today's challenge bento:** large violet scenario panel with date/label, title, short realistic situation, scenario image/approved placeholder and “Take today's challenge” action; adjacent mint five-minute panel with short expectation of what the user will do and learn.
4. **This week** horizontal calendar strip with seven day cells, clear today and completed states, navigation to dates with available challenges. Do not rely on color alone.
5. **Your progress** compact panel showing completed count, average score and streak only when genuine user data exists. Guest sees no private metrics. Empty states must explain how to begin.
6. **Challenge library** heading and a short supporting line.
7. Primary tabs exactly: **All Challenges**, **My Activity**, **Saved**. Member-only views show an explicit sign-in state to guests rather than leaking private records.
8. Filter row: Search challenges, Topic, Difficulty, Status, Date/calendar, Sort, and Grid/List toggle. Filters must compose together and expose reset/clear state.
9. Responsive challenge card grid: three columns desktop, two tablet, one mobile.
10. Load more/pagination.
11. Shared footer.

### Challenge card content

- Relevant cover image/placeholder with stable aspect ratio.
- Primary topic tag.
- Bookmark action.
- Challenge title and readable scenario excerpt.
- Published date, difficulty and estimated duration.
- Status such as Today, Available or Completed. Show the current user's score only to that user and only when a real evaluation exists.
- Card title/primary action opens the existing scenario detail route.

### Functional rules

- Reuse `ScenarioLibraryCard`, `ScenarioLibraryFilters`, scenario bookmark hooks and existing route/query contract where possible.
- Preserve search, topic, status/time, sort, pagination, saved state, My Activity and deep-link/back-navigation behavior. Map current legacy tabs (Open discussions/Most discussed) only if an approved place exists; do not expose them as competing primary tabs. Do not remove their server behavior if it is still used elsewhere.
- Calendar data must be derived from the configured publication schedule and published scenarios. Do not invent a fixed cadence, future challenge availability or historical completion.
- Progress cards must be privacy-filtered and member-specific. Scores and evaluation detail are private unless the approved backend visibility rule explicitly allows otherwise.
- Guest preview can read public challenge details; participation and private progress require eligible membership/sign-in.
- Preserve detail reader, one official response per challenge, response visibility, AI evaluation status/retry behavior and perspective-wall permissions.
- Handle loading, no results, saved empty, no activity, unavailable date, network failure and pagination end.

### Daily Challenge acceptance checklist

- Featured current scenario and mint time cue appear above calendar/progress.
- Week strip and progress are functional and accurately sourced.
- Only the three approved primary tabs appear.
- Search/topic/difficulty/status/date/sort/view controls work together; reset clears them.
- 3/2/1 card layout at desktop/tablet/mobile.
- Owner-only data never appears for guests or other members.
- Existing scenario detail and submission workflows remain intact.

---

## C. News & Insights public editorial listing — `/newsroom`

**Current page:** `resources/js/pages/newsletter/Index.tsx` (`newsletter/Index`)  
**Controller:** `PublicSite\NewsletterController@index`  
**Data source:** `newsletter_issues` and newsletter engagement services  
**Visual reference:** `reference/news-insights-reference.png`  
**Approved master requirements:** CN-04 and AC-07.

### Naming and route boundary

The page title/navigation label must be **News & Insights**. The active public route in the supplied archive is `/newsroom`; keep that technical URL and its `NewsletterController` workflow. The legacy `/insights` route is separate and retired in the archived route file. Do not redirect `/newsroom` to `/insights`, re-enable `/insights`, or merge newsletter issue and trend report tables.

### Required section order

1. Shared global header.
2. H1 **News & Insights** and subtitle **Stay curious. Stay ahead.**
3. Prominent plain-language disclosure that PMwaypoint uses AI assistance and that editorial review/sources determine publication. Use wording approved by the existing editorial workflow; do not overstate verification.
4. Filter row: search, **All types**, **All topics**, **All geographies**. Keep the three concepts separate and make each filter operate on actual controlled data.
5. Primary tabs: **Latest stories** and **Saved**.
6. Editorial lead composition: approximately 60% main lead story (large image, content type/topic/geography tags, bookmark, title, summary, metadata) and 40% supporting column with three compact story rows. Match screenshot proportions and alignment.
7. **Compact Daily Brief:** three concise curated headlines/links with date/reading context. Keep it compact; do not create a second large hero. Preserve the screenshot's slim editorial-strip density.
8. **More news & insights / latest articles:** three cards per row on desktop; two tablet; one mobile. Each card has a 16:10 image, type tag, headline, short summary, primary topic, geography, publication date, read time and bookmark. Titles must remain readable and not truncate before meaning is clear.
9. Load more or pagination using the existing route contract.
10. Related Daily Challenge CTA.
11. Shared footer.

### Classification contract — required before filters can be called complete

CN-04 requires three distinct controlled classification groups for every published item:

- Content type: exactly one of News, Insights, Trends, Analysis, Research & Reports.
- Topic: one required primary topic and optionally up to two secondary topics from the configured taxonomy.
- Geography: at least one evidence-supported location; Bangladesh, Asia and Global are initial filter groupings, with approved regions/countries extendable.

The suggested front-end data shape from the master specification is:

```ts
type ArticleClassification = {
  contentType: 'News' | 'Insights' | 'Trends' | 'Analysis' | 'Research & Reports';
  primaryTopicId: string;
  secondaryTopicIds: string[];
  geographyIds: string[];
};
```

Adapt the shape to the real API contract. Do not hardcode taxonomy arrays independently in the front end. Do not assume current `newsletter_issues.kind`, `category` or free-form `tags` represent all three approved groups.

In the supplied archive, `NewsletterController@index` exposes category/tags but no explicit content type or geography. If the live branch is the same:

1. Inspect `newsletter_issues` migrations, `NewsletterSettings`, AI generation, `NewsletterReview`, admin create/edit/review/publish and public serialization.
2. Propose the smallest backward-compatible schema/contract update to carry `content_type`, required primary topic, up to two secondary topics and evidence-supported geography IDs through the complete publication lifecycle.
3. Add a migration only after verifying migration style, existing data and rollback safety. Do not destructively reinterpret `kind` or `category`.
4. Ensure AI output includes classifications, but publication still requires the existing editorial validation/review. Unknown or unsupported geography must be sent for review, not guessed or defaulted to Global.
5. Preserve old published issues. If they cannot be safely classified from verified metadata, expose them as unclassified/legacy in the appropriate state and document the migration gap; do not fabricate metadata to make the filters look populated.
6. Implement server-side query filtering and pagination. Search, type, topic, geography and Saved must compose; reset and empty states must work.
7. Update TypeScript types and Inertia props from the server contract. Do not ship controls that merely change appearance without changing the result set.

If classification backend work is outside the authorized change scope in the live branch, deliver the visual layout with a truthful, documented blocked state and list the exact API gap. Do not label inert filters as functional.

### Content and visual rules

- Editorial and discovery-led; do not turn this into a challenge calendar or social feed.
- Actual published issues only. No invented author credentials, source citations, publication dates or read-time values.
- AI disclosure is prominent and plain language.
- Show article source references on detail pages using existing newsletter source data; this page must not invent sources.
- Preserve Saved/bookmark synchronization with detail pages and the unified saved experience where the project already supports it.
- On active search/filter results, show relevant results instead of unrelated featured content. Preserve query state on back navigation.

### News & Insights acceptance checklist

- Page name and navigation label are News & Insights.
- Disclosure, search, type/topic/geography filters and Latest/Saved tabs match the approved order.
- Lead/supporting-story composition follows the screenshot's visual proportions.
- Daily Brief is compact and contains three real links.
- Latest article cards use the approved grid and metadata.
- Every filter is backed by real data and the server query contract, or the exact blocker is documented.
- Saved, article details, comments, reactions and sources still work.
- `/insights` remains in its existing retired/compatibility state.

---

## D. Community feed — `/community`

**Current page:** `resources/js/pages/community/Feed.tsx` (`community/Feed`)  
**Controller:** `Community\PostController@index`  
**Visual reference:** `reference/community-reference.png`  
**Approved master requirements:** CN-06 and AC-09–AC-10.

### Required section order and layout

1. Shared global header.
2. Compact intro: **Grow together** and short copy about learning from real experiences, asking questions and sharing ideas. Do not add a giant banner.
3. Compact composer launcher: avatar, “Start a conversation…” input-like trigger and optional attachment affordance. Open the existing composer/dialog; do not create a second composer workflow.
4. Main two-column layout, approximately 70% feed / 30% contextual sidebar.
5. Feed primary tabs exactly: **For you**, **Latest**, **Following**.
6. Feed filter row: search conversations, All post types, All topics, sort (Newest). Use responsive wrapping/stacking.
7. Post cards in a consistent vertical rhythm.
8. Sidebar cards in this order where their data is available: profile/My Growth shortcut; Conversation in focus; Popular topics; People to follow; Today's challenge; News & Insights. Keep each compact and aligned. Do not fabricate suggestions or counts.
9. Load more/pagination as supported by the current feed service.
10. Shared footer.

### Post card requirements

- Author avatar/identity and professional context with relative/published time; anonymous users use a neutral anonymous identity with no profile link or identifying metadata.
- Follow/Following action where permitted.
- One required post type and one primary topic tag; optional title; body preview with readable line lengths; attachment preview only when permitted.
- Engagement row: Like, Clap, comments, Save, Share. Use existing action components and server contracts.
- Like and Clap are mutually exclusive per member/post; toggling must synchronize counts and selected state. Do not invent reaction counts.
- More menu and moderation/report actions appear according to owner/member/moderator permissions.

### Functional rules

- Reuse the current feed query, virtualized feed where required, feed scope hook, `PostCard` variants, `DashboardComposer` and guest composer. Confirm which post component is the canonical component before changing it; do not create duplicate action bars.
- Guest sees only allowed public posts and clear sign-in prompts. A guest must not receive private data in the payload.
- For you, Latest and Following have distinct server-backed data behavior. If For you ranking is not available, show the real default feed with a truthful label/state rather than claim personalized ranking.
- Post composer: modal/sheet; required type and topic; optional title; body; optional attachment; optional anonymity toggle; validation and clear publish action. Preserve current draft, upload, verification and posting-restriction rules.
- Post types per master spec: General Post, Question, Experience, Discussion, Achievement, Resource. Use the shared controlled topic taxonomy; do not use arbitrary required free-text tags.
- Anonymous publishing must retain private owner/moderator audit data server-side but expose none of it in public payloads, links, notifications, avatar or metadata.
- Save, share, follow/unfollow, reactions, comments, report/hide and author edit/delete must preserve existing APIs and ownership guards.
- Preserve moderation states: pending review, rejected, hidden/reported, deleted/unavailable, posting restricted, network error and empty Following.
- Contextual sidebar content is conditional on real data and visibility. On mobile it stacks after the primary feed; do not pin a desktop sidebar over content.

### Community acceptance checklist

- Compact intro and composer precede the feed.
- Three primary tabs and filters match the screenshot.
- Feed/sidebar proportions and all sidebar cards follow the approved order.
- Post card content and Like/Clap/comment/save/share/follow actions are functional and synchronized.
- Guest/member/moderator states are correct; anonymous identity never leaks.
- Composer, upload, moderation and posting restrictions are unchanged.
- Mobile feed is single-column; sidebar moves below feed; no action row overflow.

---

## Cross-page invariants

- Same approved header, footer, type, palette, spacing rhythm, button styles and card radii.
- Correct active navigation item on every target page.
- No duplicated headers or footers when `PublicLayout` chooses the member workspace shell.
- Route prefixes and back-navigation state are preserved.
- All visible links and controls are tested; no placeholder `href="#"` or inert buttons.
- No false metrics, fake AI results, fabricated user profiles, fake stories or unsupported assets.
- All four page layouts must pass the responsive viewport matrix and screenshot comparison in `04_EXECUTION_AND_QA_GATES.md`.
