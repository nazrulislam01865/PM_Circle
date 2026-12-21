# 06 — PMwaypoint Post-Implementation Correction Specification

**Status:** Authorized correction pass  
**Scope:** COR-01 through COR-08 only  
**Purpose:** Correct the specific visual and usability findings in the existing PMwaypoint implementation. This is not a page redesign.

The user's latest eight-item list is authoritative. It supersedes earlier versions of this correction document. Do not implement earlier correction requests that are not represented below unless the user separately reauthorizes them.

## 1. Source authority and implementation baseline

Follow this order:

1. Root `AGENTS.md` for repository-wide engineering rules.
2. This document for the authorized correction scope and acceptance criteria.
3. The live Laravel/React implementation for routes, data contracts, media URLs, permissions and behavior.
4. `docs/frontend-redesign/PROJECT_AUDIT.md` and `docs/frontend-redesign/PAGE_COVERAGE_MATRIX.md` as previous evidence, revalidated against the current branch where relevant.
5. Relevant sections of the approved master design specification and page specifications.

Treat the current working tree as the baseline. Preserve existing uncommitted changes. Do not repeat initial discovery or rebuild completed pages.

## 2. Canonical public layout rule

The existing approved Home page is the canonical reference for the **shared outer public layout**, including:

- Public header alignment and content width.
- Main public content max-width.
- Responsive horizontal gutters.
- Standard page-container alignment.
- Alignment of hero/banner inner content and standard section edges.
- Shared outer vertical spacing where the Home page establishes a reusable token or pattern.

“Follow the Home page layout” means adopting the same shared public shell/container system. It does not mean copying Home page sections, content, card structures or information architecture onto other pages.

Preserve each page's own approved composition:

- Daily Challenge keeps its calendar and challenge-library structure.
- News & Insights keeps its editorial lead-story and article-list composition.
- Community keeps its feed and contextual sidebar composition.
- AI at PMwaypoint keeps its own content hierarchy while using consistent public card surfaces and spacing.

Full-bleed backgrounds and artwork may remain full width. Their inner content should align to the shared Home container where appropriate. Do not change admin layout widths or admin components.

## 3. Authorized corrections and acceptance criteria

### COR-01 — Put post reaction count in the action row

**Affected surface:** Home post cards and all public post-card variants that use the same reaction/action presentation.

**Required change:**

- The reaction count currently displayed underneath the reaction/action row must be moved inline with that row.
- Place the accurate count beside the Like action, or incorporate it into the Like action presentation if that is consistent with the existing component design.
- Do not render a second reaction-count summary below the action row.
- Apply the treatment consistently to all affected post-card variants, not only one Home card instance.
- Preserve the actual reaction count, Like behavior, reaction state, accessibility labels, permissions and guest/member behavior.

**Implementation guidance:** Identify whether Home and other public feeds share a canonical post-card/action component. Prefer fixing the shared source over adding page-specific CSS. If there are genuinely different variants, make their presentation consistent without merging distinct behavior.

**Acceptance:** Each affected post card displays one accurate reaction count inline with the action row; no duplicate count remains below it; Like and other supported actions continue to work.

### COR-02 — Show actual course images on Home

**Affected surface:** Home course section and its course cards.

**Required change:**

- Render the actual published course cover/thumbnail image whenever valid image media is available.
- Trace the data path from the published course record through the backend controller/Inertia payload and TypeScript types to the card image component.
- Use the existing media URL helper or canonical image component.
- Preserve the intended aspect ratio, crop behavior and responsive sizing.
- Use the established accessible fallback only when the course genuinely has no usable image.
- Do not use generated, stock or fabricated images.

**Acceptance:** Home course cards show the correct real course image for records that have valid published media. Missing media has a deliberate fallback, not a broken image request.

### COR-03 — Align Daily Challenge and affected public pages with Home; show original challenge covers

**Affected surfaces:** Daily Challenge and any other public pages found to use inconsistent shared outer layout/container rules.

**Required change:**

- Make the Daily Challenge page follow the Home page's shared public outer layout and content-width system.
- Inspect other public pages and correct the same kind of structural width/alignment inconsistency where it exists.
- Standardize the shared public header, container max-width, horizontal gutters and section-edge alignment using existing shared components/tokens wherever possible.
- Preserve each page's own sections and page-specific composition. Do not turn Daily Challenge or other pages into copies of Home.
- Keep intentionally full-bleed backgrounds/artwork full bleed, aligning their inner content to the shared container.
- Show each Daily Challenge's original published cover image whenever valid image media exists.
- Trace the challenge media field through the backend payload and frontend type/render path. Use the established media URL helper and image component.
- Use a stable accessible fallback only when no usable original cover exists.

**Acceptance:** Daily Challenge and other affected public pages share the same outer content alignment/gutters as Home at desktop, tablet and mobile widths. Page-specific content layouts remain intact. Published Daily Challenge cards/features show their original cover images when available, with no broken image requests. Admin widths remain unchanged.

### COR-04 — Align News & Insights width with Home and show real article images

**Affected surface:** Public News & Insights listing page (`/newsroom`) and its article cards/lead-story image treatment.

**Required change:**

- Use the same shared public content-width/container system as Home.
- Align the public header, page intro, lead-story inner content and standard article sections to the shared container as appropriate.
- Preserve the News & Insights editorial composition, including lead-story/supporting-story hierarchy and existing page-specific layout.
- Render the actual published article image whenever valid media is available.
- Trace the published article's media field from the backend payload through TypeScript to the image renderer.
- Preserve image aspect ratios and editorial crops; use an accessible fallback only when no valid article image exists.
- Do not reactivate the retired `/insights` route or merge Newsletter and Trends/Insights data stores.

**Acceptance:** The News & Insights content edges align with Home's shared public container at representative viewports; the editorial design remains intact; real published article images appear when available; no broken image requests or admin changes occur.

### COR-05 — Remove specified AI at PMwaypoint disclaimer sentence

**Affected surface:** AI at PMwaypoint public overview page.

**Required change:** Remove this exact text from the page:

`Real PMwaypoint content and tools. This overview does not run AI or show simulated feedback.`

Do not replace it with invented AI claims or imply that the overview executes AI operations. Preserve any other accurate, required capability, availability, privacy or product disclosures.

**Acceptance:** The exact sentence is no longer rendered on the AI at PMwaypoint page. Other accurate disclosures and functionality remain unchanged.

### COR-06 — Standardize AI at PMwaypoint card backgrounds and spacing

**Affected surface:** AI at PMwaypoint public overview page.

**Required change:**

- Inspect the existing cards and identify the inconsistent backgrounds, surfaces and spacing.
- Apply the established public-page card surface/background treatment used elsewhere in PMwaypoint.
- Use existing design tokens and shared card primitives where appropriate.
- Standardize card padding, grid gaps, section spacing and heading-to-content spacing.
- Retain meaningful hierarchy through typography, labels, icons and semantic states rather than multiple unrelated decorative card backgrounds.
- Preserve any genuinely meaningful semantic/status colors where needed.
- Keep desktop, tablet and mobile layout behavior intact.

**Acceptance:** AI overview cards use a coherent surface/background system consistent with other public pages. Spacing and alignment are consistent without flattening meaningful information hierarchy or breaking responsive behavior.

### COR-07 — Remove “More AI resources and sources” section

**Affected surface:** AI at PMwaypoint public overview page.

**Required change:**

- Remove the `More AI resources and sources` section heading and the associated section content from this page.
- Do not remove resources, source links or navigation from other pages or workflows.
- Remove any layout gap that remains solely because this section was removed.
- Preserve unrelated AI overview sections and working navigation.

**Acceptance:** The heading and its associated section are absent from the AI at PMwaypoint overview. No unrelated resource links or other page content are removed.

### COR-08 — Use a send/pencil icon for the Community post action

**Affected surface:** Community post composer submit control.

**Required change:**

- Replace the visible text treatment of the `Post` button with the established send or pencil/edit icon treatment used by the project.
- Inspect existing icon conventions and choose the icon that best communicates the existing submit/publish action. Do not introduce a new icon library.
- Keep the control as a real button with an accessible name (for example, `Post` or `Send`) and an appropriate tooltip/title where helpful.
- Preserve keyboard operation, focus visibility, disabled state, pending/loading state, validation errors and successful submission behavior.
- Preserve guest/member permissions and composer behavior.
- Ensure the icon remains visible and correctly sized at desktop, tablet and mobile widths.

**Acceptance:** The Community composer no longer relies on a text-only `Post` label for its submit control; the icon clearly communicates the action, remains accessible and all existing posting behavior continues to work.

## 4. Shared implementation guidance

### Public layout/container alignment

- Identify the actual shared Home public container/header implementation and its design tokens before making changes.
- Reuse the canonical component/token rather than assigning independent widths on each route.
- Check guest and signed-in public shells where they differ.
- Check the affected public pages: Home, Daily Challenge, News & Insights, Community and any other public route with the same verified width defect.
- Do not alter admin shell/container widths.

### Real image/media rendering

For course, challenge and article imagery, inspect the full data path:

`published record → media/image field → controller/Inertia serialization → TypeScript type → image URL helper → rendered image component`

Fix the missing link at its actual source. Do not fabricate URLs, bypass access rules, expose unpublished media or change the schema without a demonstrated need. Use the existing fallback only when the published record has no usable image.

### Post reaction count

Fix the shared action-row presentation wherever the affected post-card component is reused. Preserve actual count values and reaction behavior. Avoid duplicated count markup in separate card variants.

### AI overview surfaces

Prefer the existing public card component and surface tokens. Avoid adding an AI-specific palette or broad global CSS rules. Ensure removing the section in COR-07 does not leave empty spacing or break the responsive grid.

### Community composer icon

Use an existing project icon. The visual change must not remove button semantics, accessible naming, focus handling or existing submit state behavior.

## 5. Verification requirements

Record each correction as **Passed**, **Partially passed**, **Blocked** or **Not applicable**, with evidence.

### Visual and responsive

- Compare Home, Daily Challenge, News & Insights and Community outer content alignment against the canonical Home container.
- Inspect other public pages only to identify/fix the same shared outer width issue; preserve their page bodies.
- Verify representative desktop, tablet and mobile widths, including 390px and a desktop width such as 1280px or 1440px. Add 320px/768px checks where a breakpoint or overflow issue is relevant.
- Confirm full-bleed artwork remains full bleed where intended and inner content aligns correctly.
- Confirm Home course, Daily Challenge cover and News & Insights article images render with correct aspect ratio and fallback behavior.
- Confirm AI overview cards and spacing are consistent.
- Confirm Community composer icon visibility and usable hit area.

### Functional

- Post reaction count remains accurate and updates consistently with Like/reaction state.
- Like and other supported post actions still work.
- Course cards still navigate to the correct course and preserve access rules.
- Daily Challenge cards retain their existing navigation and actions.
- News & Insights article navigation, bookmarks and existing filters remain intact.
- AI overview navigation and remaining cards still work.
- Community composer validation, permissions, pending/error states and submit behavior remain intact.
- Guest/member visibility, anonymity, ownership and moderation rules remain unchanged.

### Technical

Confirm available scripts in `package.json` before running them. Run relevant focused tests and, where applicable:

```bash
npm run types:check
npm run build
git diff --check
```

Run broader regression suites if shared public layout, shared post-card components, image data contracts or shared UI primitives have multiple consumers.

Do not report a test as passed unless it was actually run. Separate inherited failures from new regressions.

### Previously observed build issue

A previous local build failed because `resources/content/homepage-growth.json` was missing while `config/homepage-growth.php` attempted to read it; the frontend type layer was also reported to reference the same file. Check the current branch before assuming this remains unresolved. If it still fails, diagnose and restore/reconstruct the canonical file only from verified history and contracts. Do not create an empty JSON file or bypass Wayfinder/Vite generation.

## 6. Required QA output

Create or update:

`docs/frontend-redesign/CORRECTION_QA_REPORT.md`

Include:

- Date and branch/commit context if available.
- Status and evidence for COR-01 through COR-08.
- Files changed, grouped by shared public shell, post cards, course/challenge/article media, AI overview and Community composer.
- Public routes and viewport sizes visually checked.
- Tests and commands run with actual pass/fail results.
- Image media availability/fallback findings.
- Remaining blockers, limitations or inherited failures.
- Confirmation that admin layouts and unrelated modules were not changed.

Update `docs/frontend-redesign/PAGE_COVERAGE_MATRIX.md` only for rows affected by verified changes. Do not recreate the original audit or erase historical evidence.

## 7. Stop condition

Complete only COR-01 through COR-08. Do not implement earlier correction lists, invent additional requirements, redesign entire pages, add unrelated features, change database schema without demonstrated need, deploy or push changes. Report results and stop.
