# 05 — First Delivery: Home + Daily Challenge

## Authorization boundary

**Implement only these two page bodies in this delivery:**

- Home: `/` → `resources/js/pages/public/Home.tsx`
- Daily Challenge library: `/daily-challenge` → `resources/js/pages/scenarios/Index.tsx`

The complete four-page specification is retained for context, but **News & Insights (`/newsroom`) and Community (`/community`) are explicitly deferred**. Do not edit their page bodies, controllers, queries, CSS, data contracts, publishing/review workflows or tests except where a strictly necessary shared-shell change causes a regression that must be corrected. Do not proactively redesign them. Stop after Home and Daily Challenge have passed their QA gates and provide a report. Wait for explicit authorization before Batch 2.

## Source hierarchy

1. `reference/PMwaypoint_Frontend_Design_Discovery_Master_Specification_V1.0.md` is authoritative for approved brand tokens, content order, architecture, responsive behavior, privacy/access rules and acceptance criteria.
2. `reference/home-page-reference.png` and `reference/daily-challenge-reference.png` are the visual composition references for the two pages.
3. The live repository, verified controller/query/service contracts, permissions and current tests determine safe implementation details.
4. Other screenshots/spec sections are context only for this batch. They do not authorize implementation of News & Insights or Community.

Do not silently resolve a material conflict. Record it in `PROJECT_AUDIT.md` and follow the approved master specification unless a live-code constraint requires a safe, documented adaptation.

## Required Claude Code workflow

### Step 0 — Baseline and discovery (audit only)

Read `CLAUDE.md`, `AGENTS.md`, the full `docs/frontend-redesign/` guidance and the master specification. Inspect the live working tree and all reference images. Do not modify source code in this step.

Trace both target experiences end-to-end:

- route → controller/action → query/service → Inertia props → page → child components → CSS/assets;
- guest/member variants and server-side access rules;
- existing navigation, footer, shared page shell and route helpers;
- current tests, package scripts, browser/screenshot tooling and existing uncommitted changes.

Create:

- `docs/frontend-redesign/PROJECT_AUDIT.md`
- `docs/frontend-redesign/PAGE_COVERAGE_MATRIX.md`

The coverage matrix must map every required visible section, control, data source and interaction for Home and Daily Challenge to a verified file/contract/test. Mark each item `existing`, `needs change`, `blocked by data/API`, or `not applicable`. Record the baseline test/build results and any missing approved assets/fonts. Inspect the wider app only to assess shared-shell blast radius; do not edit deferred page bodies.

**Gate 0:** No application source changes; audit and matrix complete; route/data contracts and existing changes documented.

### Step 1 — Shared foundation required by these two pages

Implement only the minimum shared design-system and shell work needed to make Home and Daily Challenge match the approved brand and references. Use the approved tokens:

- Electric Violet `#5535D4`
- Fresh Mint `#40DCC0`
- Deep Ink `#211D35`
- Soft Lavender `#F8F7FC`
- Pure White `#FFFFFF`
- Slate Grey `#716D80`
- Space Grotesk for Latin text; Noto Sans Bengali fallback
- 8px spacing unit, 12px card radius, 8px button radius

Use the existing `PublicLayout`, header/nav loaders, footer, route registry/helpers and reusable UI where appropriate. Audit legacy token consumers before changing shared styles. Scope tokens and CSS safely; do not perform broad replacements or break unrelated/admin/auth screens. Preserve navigation links and existing guest/member behavior. Match CN-00 where the shared shell is in scope.

Do not redesign News & Insights or Community bodies. Do not change their controller/query contracts. If a shared style change affects them, run a quick visual/regression smoke test and correct any unintended regression without changing their page design.

**Gate 1:** Approved tokens/fonts handled truthfully; shell/header/footer render correctly on the two routes; no unrelated regression; checks pass.

### Step 2 — Home page implementation

Use CN-01 and AC-03 in the master specification. Follow the approved section order and screenshot composition:

1. Shared desktop header / mobile navigation.
2. Mixed hero: “Get better. Every day.”, short supporting copy, clear actions, human-centered visual area, today's challenge preview and latest insight/member context where real data exists.
3. Compact activity summary using real production values only.
4. Daily Brain Gym bento: violet scenario feature, mint time/effort cue and three concise growth/action steps.
5. News & Insights editorial preview: lead story and compact supporting stories; links go to the active `/newsroom` route, but do not alter that page.
6. Grow together community preview using eligible real posts; links go to `/community`, but do not alter that page.
7. The everyday habit section: understated practical habits/cards, no pressure-based gamification.
8. More ways to grow: four clearly marked coming-soon previews (Exam Simulator, AI Resume Assistant, AI Interview Preparation and AI-assisted Courses). Do not imply these are active or invent release dates.
9. Concise final CTA.
10. Shared footer.

Preserve actual Home V2 component/data contracts, guest/member behavior, visibility configuration, any existing promotional/reward logic, cache behavior and admin preview. Use approved assets already present. Do not generate images or fabricate people, avatars, metrics, activity, article content or dates. If an asset is missing, use a context-specific placeholder with the intended aspect ratio and accessible alt text, and record the gap.

Match the Home reference for content hierarchy, section widths, column proportions, image placement, card density, spacing rhythm, CTA and footer. The master specification controls approved content order if any incidental screenshot detail conflicts with it. Mobile reading order: text/primary action first, then visual; avoid horizontal overflow or overlapping fixed navigation.

**Gate 2:** All sections present in the approved order; every visible CTA has a valid action/destination; guest/member output is correct; no false metrics/assets; Home-specific tests pass; desktop/mobile screenshots captured and compared; visual deltas logged and corrected or explicitly documented.

### Step 3 — Daily Challenge list implementation

Use CN-02 and AC-04. Target `/daily-challenge` and the verified live equivalent of `resources/js/pages/scenarios/Index.tsx`.

Required page structure:

1. Daily Challenge title and concise introduction.
2. Featured “Today's challenge” scenario with relevant image, title/context and clear CTA, alongside a mint five-minute practice/AI-feedback information panel.
3. Weekly calendar strip with seven days, current day, completion state and usable date navigation where supported.
4. Compact private progress summary (completed, average score and streak only where verified data exists).
5. Challenge Library heading and intro.
6. Exactly three primary tabs: **All Challenges**, **My Activity**, **Saved**.
7. Functional controls: search, topic, difficulty, status, date, sort and grid/list selector. Controls must compose and reset correctly.
8. Challenge cards: relevant image, topic, title, scenario excerpt, date, difficulty, duration, owner-only status/score where allowed, bookmark and detail navigation.
9. Load more/pagination according to the existing backend contract.
10. Shared footer.

Use three columns on desktop, two on tablet and one on mobile. Preserve challenge detail, response drafting/submission, one-submission rules, AI evaluation, perspective wall, comments, saved/bookmark synchronization and back-navigation context. Do not redesign the challenge detail page in this batch unless a shared component change causes a regression that must be fixed.

Use verified scenario/response/bookmark data. Do not invent publication cadence, completion status, scores, average or streak. Guest users may see permitted public content but must never receive private activity or evaluation data. `My Activity` and `Saved` must use real membership/access behavior. If weekly data is unavailable, implement a truthful date strip from an existing supported schedule; do not manufacture challenge availability or completion states. Any missing contract must be recorded, not papered over with local fake data.

Match the Daily Challenge screenshot for the featured bento, week strip, progress-card density, library hierarchy, filter alignment, card proportions, status treatment and load-more placement. Make filters usable on small screens; avoid clipped controls and fixed elements covering content.

**Gate 3:** Three tabs and supported filters work together; featured challenge/calendar/progress are data-backed; private data is not exposed to guests; existing detail/submission flows remain intact; scenario regressions pass; desktop/tablet/mobile screenshots captured and compared; all mismatches corrected or documented.

### Step 4 — Integrated QA and stop

Run, at minimum:

- `npm run check`
- `npm run types:check`
- `npm run build`
- relevant existing Laravel feature/unit tests for Home and scenarios/challenges;
- `php artisan route:list` for `/` and `/daily-challenge` (adapt to actual route names and prefixes);
- `git diff --check`

Discover the repository's actual test commands and run the narrow relevant tests first, then broader regression tests. Do not invent test file paths or scripts. Capture screenshots for both routes at 1440px, 1280px, 1024px, 768px, 390px and 360px widths (or the nearest supported browser viewports). Include full-page captures and at least one interactive-state capture for filters/tabs where supported. Compare with the supplied desktop references and record the browser viewport used.

Check:

- correct content order, spacing, widths, alignment, imagery/aspect ratios, typography, colors and card density;
- functional navigation, CTAs, tabs, filters, sort, grid/list, bookmarks, calendar interaction and load more;
- guest/member access and private-data handling;
- keyboard operation, visible focus, semantic headings/labels, contrast, 44px touch targets and reduced motion;
- no console errors, broken images, horizontal overflow or overlapping sticky/bottom navigation;
- shared shell changes have not regressed the deferred `/newsroom` and `/community` pages (smoke-test only; do not redesign them).

Create `docs/frontend-redesign/BATCH_1_HOME_DAILY_CHALLENGE_QA_REPORT.md` with changed files, test commands/results, screenshot evidence/paths, acceptance checklist, known blockers and remaining visual deltas. Do not claim pixel parity unless actual screenshots were captured and inspected.

**Final stop condition:** Home and Daily Challenge are complete and QA-reported. Do not begin News & Insights or Community. Summarize what changed, what passed/failed and what requires a decision. Wait for the user's explicit next-batch instruction.

## Single-session execution prompt

After placing the pack in the repository, start Claude Code and paste:

```text
Read CLAUDE.md and AGENTS.md first. Then read docs/frontend-redesign/README.md and all docs/frontend-redesign/*.md files, including 05_FIRST_DELIVERY_HOME_AND_DAILY_CHALLENGE.md, plus the complete master specification and the two relevant reference screenshots.

Execute Batch 1 only: Home and Daily Challenge. Follow Steps 0–4 in 05_FIRST_DELIVERY_HOME_AND_DAILY_CHALLENGE.md and the corresponding phase prompts in 04_EXECUTION_AND_QA_GATES.md. First perform audit-only discovery and create PROJECT_AUDIT.md and PAGE_COVERAGE_MATRIX.md. Do not edit application source until the audit gate is satisfied. Then implement the minimum shared foundation, Home, Daily Challenge, and integrated QA in order. Stop after creating BATCH_1_HOME_DAILY_CHALLENGE_QA_REPORT.md.

Do not implement or redesign News & Insights, Community, admin, authentication, billing, profile or unrelated modules. Do not modify their page bodies or backend workflows. Preserve all existing user changes, Laravel/Inertia contracts, permissions and functional behavior. Do not fabricate production data or assets. Do not claim screenshot parity without visual screenshot evidence. If blocked by missing API/data or a conflict, document the exact issue and choose the smallest safe implementation; do not silently invent a rule.
```
