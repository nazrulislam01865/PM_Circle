# Newsletter AI Studio — Screen & Interaction Contract

This contract translates references 07–12 into implementation-ready UI and behavior requirements. The original references 01–06 for Backend Setup remain specified in `NEWSLETTER_PIPELINE_IMPLEMENTATION.md`.

## 0. Shared Studio shell and screen boundary

The four Studio destinations are `1. Backend Setup`, `2. Review Queue`, `3. Live Preview`, and `4. Memory & Logs`. Keep the top navigation horizontal as shown; it is not a second left sidebar. Reuse the authenticated PMWaypoint AdminLayout/global header/sidebar according to existing route conventions. Inside the feature body, build the navy compact Studio navigation, PMWaypoint brand area, status indicator, and `Simulate Pipeline Run` control.

The application body shown in the references is the target. Exclude the Gemini header/logo and lower black Canvas footer/report bars around the captured app. These are screenshot-host UI, not application UI.

Keep the screenshot's visible copy verbatim during this implementation, even where it says `AI Insights Studio` or `Insights Feed`. The feature itself remains Newsletter and must not be coupled to the existing Insights / Newsroom namespace.

## 1. Review & Publish Queue — reference 07

### 1.1 Page header

- H1: `Review & Publish Queue`.
- Supporting text: `Edit headlines, takeaways, prose, and SEO metadata inline before approving live.`
- Right-side action: `Open Live Preview`.

### 1.2 Desktop layout

- Centered content rail consistent with the screenshot.
- Two columns: compact queue list on the left; selected article/editor panel on the right.
- Queue column is visibly narrower than editor column (roughly 29% / 71% within the content rail; tune by reference screenshot comparison, not by arbitrary fixed screenshot pixels).
- The queue and editor align at the top. Maintain the editor card's internal hierarchy and thin separators.

### 1.3 Queue list

Section heading: `QUEUED & RECENT ARTICLES`; count at right.

Each selectable card contains:
- Status badge.
- Confidence value only if an actual confidence assessment exists.
- Headline (two lines in the reference design).
- Category/topic.
- Created/published time metadata.

Required visual status variants represented by the reference:
- Green success: `Published`.
- Green success variant: `Published (Fallback Cover)`.
- Green ready/published variant: `Ready / Published`.
- Blue draft: `Manual Draft`.
- Amber/held: `Held: Confidence 72%`.

These status strings illustrate presentation. Build the status mapping from the server's actual workflow state. Do not seed the 11 items in the screenshot, use fake dates, or force a confidence value. Count is data-derived.

Selection behavior:
- Single selected article at a time.
- Active card border/background matches reference.
- Selecting a different card loads its latest authorized revision in the editor.
- If current editor is dirty, require Save / Discard / Cancel before switching; do not silently drop edits.
- Loading, no-results, error and pagination states must preserve the visual language and avoid layout jumps.

### 1.4 Editor header and actions

The editor panel begins with:
- Current lifecycle status badge.
- Confidence badge/value if available.
- `Save Draft`.
- `Preview`.
- Primary green `Approve & Publish`.

Actions must be real:
- **Save Draft:** validate and persist the current content revision; show server-confirmed saved state and timestamp.
- **Preview:** open the private preview for the exact current editor state, including unsaved changes. It must not publish.
- **Approve & Publish:** open a confirmation with article/headline/revision context; server must re-check permission, state, revision, confidence gate, safety, verified URL policy, and idempotency before publishing. Show actual result only after server response.
- Do not allow stale revision approval. Return a conflict state and reload/merge when the article changed elsewhere.
- For a previously published article, keep the action's screenshot position and label; it may publish an explicit changed revision after confirmation. Never silently duplicate an unchanged revision.

### 1.5 Hero visual block

- Label: `16:9 Editorial Hero Visual (No text/logos)`.
- 16:9 image container with rounded border.
- Controls: `Regenerate Editorial Visual` and `Test Fallback Cover`.
- Preserve existing approved image until new generation succeeds.
- Regenerate uses the actual configured visual provider, current article context and selected style. Show progress/errors without collapsing the container.
- Test fallback must exercise the fallback path without publishing or changing the live article.
- Show truthful not-configured/error state in the same position if no image provider or fallback exists.

### 1.6 Inline editor fields (exact order)

| Order | Label | Control | Required behavior |
|---:|---|---|---|
| 1 | `TOPIC BADGE` | Single-line input | Persist category/topic association; validate against allowed value or authorized custom topic rules. |
| 2 | `HEADLINE` | Single-line input + character counter | Live count; use configured max headline length (reference sample 80 / 85). Server validates the same limit. |
| 3 | `SUBHEADLINE / STANDFIRST` | Multiline textarea | Preserve editor text; enforce applicable length/content policy. |
| 4 | `KEY TAKEAWAYS (3 BULLETS)` | Three individual single-line controls | Preserve exactly three ordered takeaways in the screenshot layout; validate non-empty according to editorial policy. |
| 5 | `ARTICLE BODY (SEPARATE PARAGRAPHS WITH BLANK LINE)` | Multiline textarea/editor | Preserve blank-line paragraph breaks and safe formatting; do not collapse paragraphs. |
| 6 | `SEO SLUG` | Single-line input | Validate slug uniqueness/allowed characters; preserve explicit editor changes. |
| 7 | `META DESCRIPTION` | Single-line input | Character count/SEO limit from actual shared policy. |
| 8 | `VERIFIED SOURCE ATTRIBUTION (LIVE GROUNDED URLs)` | Read-only source chips/list | Only show sources with actual fetched URL, domain, verification status and checked time. |

At desktop, Topic Badge and Headline share one row; SEO Slug and Meta Description share one row. At narrow widths they stack without overflow.

### 1.7 Responsive behavior

- Desktop: queue and editor side-by-side.
- Tablet: retain two columns only while both remain usable; otherwise stack queue above editor.
- Mobile: queue list first, selected editor second; all controls full width; actions wrap; no page-level or editor-level clipped horizontal scrolling.
- Sticky action bars only if consistent with existing AdminLayout patterns and do not obscure fields.

## 2. Live Preview — reference 08

### 2.1 Preview toolbar

Top-left mode switch:
- `Insights Feed` (default selected in screenshot).
- `Article Detail View`.

Top-right viewport switch:
- `Desktop` (default selected in screenshot).
- `Mobile (390px)`.

These are real controlled state controls. Preserve selected treatment and accessible labels. Changing mode or viewport must alter the visible preview canvas.

### 2.2 Preview surface

Render a framed preview surface separate from the PMWaypoint admin shell. The canvas has a white background, thin border/radius and public-facing editorial presentation.

Masthead:
- `PMWaypoint` brand.
- `+ INSIGHTS` section label.
- Current display date and timezone (the reference shows Asia/Dhaka UTC+6).
- Date/time must be based on actual current preview content/timezone settings, not hardcoded to the screenshot date.

### 2.3 Feed layout

Featured article:
- Desktop two-part hero row: 16:9 visual on left; category, headline, standfirst, freshness/source metadata and `Read full story` on right.
- Use current selected/published content from the authorized source. If previewing a draft, show a visible private-preview indicator outside the public-facing canvas or in the preview toolbar.

Below the hero:
- Section label `PUBLISHED INSIGHTS & INTELLIGENCE`.
- Two-column card grid at desktop width.
- Each card: 16:9 artwork, topic/category, timestamp/freshness, headline, summary, real engagement indicators where supported, `Read full story` route.
- Preserve image object-fit, media ratio, card padding, metadata scale, title line behavior and footer action alignment from the reference.

### 2.4 Article Detail View

The reference confirms the mode switch but does not depict the selected state. Do not invent a novel visual system. Audit the existing public article/detail template and use it as the base, adapting it to the preview canvas. Display actual article fields, hero visual, title, category, standfirst, body paragraphs, takeaways and verified sources where present. The preview must stay private for unpublished revisions.

### 2.5 Viewport behavior

- Desktop preview uses the desktop feed composition and two-column cards.
- Mobile preview constrains only the preview canvas to 390 CSS px (or viewport width if smaller); the surrounding AdminLayout remains at its normal responsive width.
- Mobile feed becomes one column, text wraps naturally, actions remain tappable, and no inner x-axis overflow occurs.
- Do not just apply `transform: scale()` to a desktop screenshot. Render the real responsive layout at the selected preview width.
- On narrower physical devices, allow the preview canvas to scroll vertically; do not clip article content.

## 3. Simulate Zero-Failure Pipeline Run — references 09–12

### 3.1 Entry and initial modal

The top Studio action `Simulate Pipeline Run` opens a modal above the currently active screen.

Title: `Simulate Zero-Failure Pipeline Run`.
Subtitle: `Choose a real-world scenario to test deduplication, fallbacks, and token savings.`

Four selectable cards in two columns:
1. `Normal Fresh News Run` — `Passes 30d cooldown → writes → publishes`.
2. `Duplicate News Detected` — `Caught at 410 tok (84% match) → auto-pivots`.
3. `No Fresh News Available` — `Triggers Step 3 Fallback seamlessly (0% fail)`.
4. `Image API Timeout` — `Applies clean Fallback Cover without crashing`.

The selected card has a visible blue border/focus treatment. Initial state shows `Live Tokens: 0`, `Close`, and `Run Simulation` as in the screenshot. Treat 0 as the initial run counter, not an account-wide balance.

### 3.2 After running

Keep the dialog open. Render five ordered status rows below the scenario cards. Each row contains step label/result text on the left and token delta / `OK` on the right. Use green for success, amber for warning/recovery, and blue for an informational fallback state. Keep the token footer and action controls.

Show a clear `SIMULATION` or `DRY RUN` marker so that simulated results cannot be confused with real published articles or production activity. The reference wording may remain visible, but any simulated completion statement must be unambiguously identified as simulated.

### 3.3 Scenario-specific stages

**Normal Fresh News Run — reference 12**
- Fresh verified source scan.
- 30-day cooldown and safety check.
- Stage 2 single-pass editorial write + SEO JSON.
- 16:9 editorial visual generation result.
- Confidence gate decision and simulated publish/log outcome.

Reference-only sample values: +430, +120, +1610, `OK`, confidence 91% against 75% gate, and 2,160 tokens. Bind real runs to actual provider/usage data. Deterministic simulation fixture values are acceptable only with an explicit simulation indicator and must not be presented as real token charges.

**Duplicate News Detected**
- Exact URL/keyword and/or semantic duplicate check using the real deduplication decision service.
- Do not publish the duplicate.
- Show actual auto-pivot to another eligible topic when configured; otherwise show the configured fallback/skip/notify path.
- Similarity percentage and scan tokens must come from real data or an explicitly labelled deterministic test fixture; do not hardcode 84%.

**No Fresh News Available — reference 11**
- Show zero fresh articles within the configured freshness window.
- Execute the actually configured Step 3 policy. The screenshot's Evergreen Practical Guide is the example branch, not the only possible policy.
- Show safety/cooldown verification, evergreen generation if that policy is selected, and simulated would-publish outcome only if applicable.
- Reference-only values: +360, +120, +1580, `OK`, and 2,060 tokens.

**Image API Timeout — reference 10**
- Show the image API timeout as an amber warning.
- Execute configured fallback-cover behavior if enabled and available.
- Show whether fallback was applied or whether configured review/skip/notify policy intervened.
- Never claim fallback success unless the fallback asset was resolved.
- Reference-only values: +440, +110, +1640, and 2,190 tokens.

### 3.4 Modal accessibility and lifecycle

- Use the project's existing Dialog/Radix primitive; do not create a bespoke inaccessible overlay.
- Focus enters the dialog, remains trapped, and returns to the invoking action on close.
- Escape and close button close the dialog where safe; prevent accidental close during an active request or ask for confirmation if cancellation is supported.
- Lock background scroll; ensure backdrop and dialog z-index follow existing modal-layer tokens.
- On completion, users can run another scenario without closing; selecting a different scenario resets result rows before the next run.
- Include pending, success, partial/recovered, unavailable, and error states.
- Modal fits within `100dvh`, scrolls internally on small screens and uses a single-column scenario grid at mobile width.

### 3.5 Simulation safety

The UI says Simulate; it must be a dry-run. Do not send a real newsletter/campaign, publish externally, mutate a live subscriber list, activate schedules, write a production article, or invoke billable providers by default. Prefer scenario adapters/test fixtures around the real pipeline decisions. Store logs with an explicit simulation type and keep them out of production analytics/memory. If an operator enables a live provider test later, require explicit confirmation and disclose possible provider cost before execution.

## 4. Memory & Logs destination

This top-level tab is visible in all shell references but has no supplied page screenshot. It must not be left as a blank or inert tab. Audit current logging and dedupe persistence, then implement real records and truthful filters. Do not invent metrics, run stages, source records, dedupe entries or uptime. Because there is no screenshot, use the existing admin design system and record the inferred layout in the coverage audit before implementing it.

## 5. Shared interaction state map

| Interaction | Required state/result |
|---|---|
| Top tab selection | Route-backed destination + active top tab |
| Queue item selection | Selected record ID + exact revision + dirty editor state |
| Save Draft | Pending → server saved/rejected; update status only after response |
| Preview | Private rendered preview from current editor buffer |
| Approve & Publish | Confirmation → permission/revision/content checks → server publish result |
| Regenerate visual | Pending → new asset ready/error; preserve previous asset until success |
| Test Fallback Cover | Dry-run fallback test result; no publication |
| Feed/detail toggle | Selected preview presentation |
| Desktop/mobile toggle | Preview CSS viewport width 100%/390px |
| Scenario selection | Scenario ID; clear previous run output |
| Run Simulation | Pending → stage rows + simulation token count/result |
| Close modal | Clear ephemeral scenario result and restore focus |
| Memory & Logs filters | Query/filters applied to real records |

## 6. No-fake-data contract

The images contain sample titles, sample topic labels, dates, count badges, confidence values, source names, SEO slug, token amounts, matching percentage and scenario outcomes. Treat them as visual references, not a production seed dataset. Production displays must be data-driven. Test fixtures must be isolated and visibly identified as test/simulation. Never report a successful action until its server result is confirmed.
