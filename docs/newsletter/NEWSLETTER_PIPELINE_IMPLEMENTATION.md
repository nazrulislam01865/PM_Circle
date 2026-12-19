# PMWaypoint Newsletter AI Studio — Implementation Contract

## 1. Feature identity and scope

Implement the four-step **Newsletter Backend Pipeline Setup** experience shown in `reference/` as a separate Newsletter feature within PMWaypoint.

The user has clarified that these screens belong to the Newsletter, not the existing Insights / Newsroom feature. Therefore:

- Use a separate Newsletter route, page/component namespace, backend ownership, documentation folder, and tests, following the repository's actual conventions.
- Do not implement the work under `resources/js/pages/admin/Insights*`, `resources/js/components/admin/insights/`, `docs/insights/`, or existing Insights routes merely because the screenshots contain the visible phrase `AI Insights Studio`.
- Do not change, rename, remove, or regress the existing Insights / Newsroom module.
- Preserve the visible screenshot wording and layout as the visual reference. The `AI Insights Studio` brand text is visible in the supplied screenshot; record it as a product-label discrepancy against the user's Newsletter feature naming rather than globally renaming the existing application or silently redesigning the screen. Do not let this discrepancy change the Newsletter feature boundary.
- Reuse the PMWaypoint global admin/application shell only where the existing page authorization and layout conventions require it. Reuse global header/sidebar; implement the screenshot's own body and top-level studio navigation in the feature content area.

## 2. Confirmed project baseline from the supplied archive

The supplied repository snapshot indicates:

| Concern | Existing project baseline |
|---|---|
| Backend | Laravel 13.x, PHP 8.3 |
| Database | PostgreSQL |
| Frontend | React 19 + TypeScript |
| Page delivery | Inertia.js v3 |
| Styling | Tailwind CSS v4, existing PMWaypoint CSS/tokens |
| UI primitives | shadcn/ui / Radix primitives, Lucide React |
| Build | Vite |
| Queue | Laravel queue; inspect actual configured driver and workers |
| Realtime | Laravel Reverb / Pusher are present in the project |
| Authentication | Laravel Fortify and existing admin authorization/middleware |

Verify all versions and configuration in the live checkout before coding; the archive is a snapshot, not proof of the current working tree.

The repository already contains:

- `CLAUDE.md` and `AGENTS.md` with project-wide conventions and an existing Insights / Newsroom feature contract.
- `PMWaypoint_Design_Guidelines (1).html` and `PM_Circle_Design_Guidelines (1).html` at repository root.
- A weekly trend digest path: `app/Mail/InsightWeekly.php`, `app/Jobs/DeliverInsightWeekly.php`, and `resources/views/mail/insights-weekly.blade.php`.
- Existing AI providers, usage accounting, email delivery, jobs, scheduling, authorization and admin layout code that must be audited before any new service or schema is proposed.

The archive contains no dedicated `newsletter/` source directory or named Newsletter pipeline implementation. The weekly trend digest is not equivalent to the configurable scheduler, two-stage generation, review queue, run logs, deduplication and fallback controls represented in the screenshots.

## 3. Source-of-truth hierarchy

1. Six supplied screenshots in `reference/` — visible screen composition, field positions, control states, labels, spacing, hierarchy, and displayed values.
2. Official `PMWaypoint_Design_Guidelines (1).html` — shared colors, typography, font control, spacing, borders, shadows, radii, and component rules.
3. Existing live repository — routing, authorization, layouts, AI provider integration, usage accounting, queue/scheduler, email, persistence, logging, and code conventions.
4. This implementation contract — feature boundary, required audit, behavior, and acceptance.
5. Existing Insights / Newsroom documentation is **not** a Newsletter product specification. It applies only to the separate Insights feature and must remain intact.

Do not invent screenshot content. If a backend behavior is not specified by the screenshots, infer only where required for a functional, safe workflow, document the inference, and preserve visible presentation.

## 4. Screenshot inventory and exact visible UI scope

### Shared studio shell

The screenshots show a compact dark navy studio header inside the PMWaypoint content surface, with:

- PMWaypoint mark/name and the visible subtitle `AI Insights Studio`.
- Four top-level navigation items: `1. Backend Setup`, `2. Review Queue` (with count badge `2` in the reference), `3. Live Preview`, and `4. Memory & Logs`.
- A status indicator reading `100% Uptime • Smart Fallbacks On`.
- `Generate Draft` action (renamed from `Simulate Pipeline Run`; staff without `newsletter.create` still see the old label).
- Main page title `Backend Pipeline Setup` and supporting description `Zero-failure publishing with 30-day deduplication memory and low-token 2-stage generation.`
- Smart-defaults status message.
- A two-column desktop arrangement: four-step setup workspace on the left and persistent Configuration & Token Summary on the right.

Preserve those visible labels in the reference implementation unless the user supplies an updated approved screenshot. Do not use this visible brand phrase as a reason to place the feature inside the existing Insights / Newsroom domain.

### Stage 1 — Mode & Caps

Two mutually exclusive mode cards:

- `Auto Mode (Scheduled)` — recommended/active in screenshot 01/02. Description covers researching, deduplicating, writing, generating a visual, and gated auto-publishing.
- `Manual Mode (Research & Review)` — active in screenshot 03. Description covers entering a custom topic/angle and sending an AI draft to an editable Review Queue for human approval.

Auto mode body:

- Schedule Builder with `Weekly Days` and `Specific Dates` modes.
- Publish-day buttons: Mon, Tue, Wed, Thu, Fri, Sat, Sun.
- Publish time slots with remove controls and `+ Add Slot`.
- Timezone selector; the reference default is `Asia/Dhaka (UTC+6)`.

Manual mode body:

- `Topic / Headline Idea` text field.
- `Optional Focus Angle` text field.
- Clear text that drafts go to Review Queue for human editing and approval.
- `Generate Draft to Review Queue` action.

Both modes:

- `Max Posts Per Day` decrement/value/increment control; reference value is 2.
- `Share Deduplication Memory` toggle and explanatory text.
- Step navigation with Previous/Next and `Step 1 of 4`.

Screenshot 01 and screenshot 02 are duplicate scheduled-mode references; screenshot 03 documents Manual Mode. Do not omit Manual Mode.

### Stage 2 — Topics & Freshness

- Heading: `Topics, Audience & Freshness` with supporting description.
- Core topic chips, including the visible examples Project Management, AI in Enterprise, ERP & Digital Transformation, Agile & Scrum, PMO Leadership, and Bangladesh Tech & Careers.
- Add-topic input and Add action.
- Target audience chips: Project Managers, IT & ERP Leaders, Agile Coaches, Tech Founders.
- Focus region chips: Global, Bangladesh & South Asia, North America, Europe.
- Smart Topic Rotation (Round-Robin) toggle.
- News Freshness Window choices: Last 24 Hours, Last 72 Hours, Last 7 Days.
- Source Diversity Cap selector; screenshot shows `Max 2 articles per source domain / week`.
- Step progress, summary panel, previous/next controls.

### Stage 3 — Dedupe, Safety & Zero-Failure Fallbacks

- Heading: `Deduplication, Safety & Zero-Failure Fallbacks`.
- Topic cooldown / three-layer deduplication section with a 30-day setting.
- Layer 1: Hard URL & Keyword; exact/URL dedupe, labelled 0 tokens.
- Layer 2: Semantic Similarity Filter with adjustable threshold; screenshot shows 73%.
- Layer 3: Breaking Update exception with toggle and `Allow major news` explanatory text.
- Lightweight Content Safety Exclusions section, including the visible exclusion chips: Pornography / Adult, Religious / Sectarian, Gambling & Betting, Hate Speech, and Unverified Rumors. Preserve the reference's shown active/disabled treatment and allow adding exclusion categories.
- Zero-Failure Fallbacks section with three mutually exclusive policies:
  - Generate Evergreen Guide (recommended).
  - Skip Schedule & Log.
  - Notify Admin Only.
- Auto-Publish Confidence Gate slider; screenshot shows 75% and describes holding low-scoring content in Review Queue and notifying an admin.
- Step progress, summary panel, previous/next controls.

### Stage 4 — Quality & Tokens

- Heading: `Editorial Quality, Visuals & Token Optimizer`.
- Layout & SEO Hygiene section:
  - Target Word Range selector; reference shows Standard Editorial (600–850w).
  - Max Headline Length (chars); reference shows 85.
  - Auto-generate SEO Slug & Meta toggle.
  - Verified Live URLs Only toggle.
- AI Hero Image & Visual Fallback section:
  - Master enable/disable toggle.
  - 16:9 editorial-artwork note; no embedded text, watermarks, or brand logos.
  - Three visual treatments: Editorial Monochrome + Cyan, Minimal Architectural, Abstract Systems & Data.
  - Auto Fallback Cover on API Timeout toggle; visible note says never halts publish.
- Low-Token 2-Stage Pipeline & Circuit Breaker section:
  - Stage 1: Cheap Scan, approximately 450 tokens; lightweight headline/snippet scan and duplicate filtering before writing.
  - Stage 2: Single-Pass Write, approximately 1,650 tokens; writes editorial, key takeaways and SEO JSON in one structured call.
  - Max Retries (Circuit Breaker) selector; reference shows 2 retries (Recommended).
  - Monthly Cost Cap (Auto-Pause) value; reference shows 15.
- Stage 4 footer shows Previous and `Step 4 of 4`; do not invent a next step. Later user change: the footer also has `Save Settings`; once the server confirms the save, all four stages stay ticked (`setup_complete` in the settings record) and the footer says the setup is complete.

### Persistent Configuration & Token Summary

Across all four setup stages, reproduce the right-side summary card and its hierarchy:

- Configuration & Token Summary title and failure/status chip.
- Mode.
- Active Topics (count and Round-Robin indicator).
- Cooldown Window (30 Days / 3-Layer in references).
- Zero-Failure Protections count.
- Monthly Cap.
- Est. Tokens / Article.
- Est. Monthly Cost and progress bar.
- Note explaining Stage 1 duplicate skips and token savings.
- `Generate Draft` action (renamed from `Simulate Pipeline Run`; staff without `newsletter.create` still see the old label).

All summary values must derive from saved/current form state and truthful backend estimates. Values shown in screenshots are reference/default state only. Do not hardcode fabricated runtime uptime, success, cost, savings or protection counts as live facts.

## 5. Mandatory audit before implementation

Before editing, Claude must:

1. Run `git status --short --branch`, inspect `git diff`, and preserve every existing user change.
2. Read root `CLAUDE.md`, root `AGENTS.md`, this folder's README and this contract.
3. Inspect both official design guideline HTML files and identify the active theme/font mechanisms. Determine how the project centrally controls font family, size, weights, theme variables, dark/light modes, and responsive breakpoints. Do not install or hardcode a new font.
4. Inspect global admin/application layout and navigation, route definitions, middleware, admin roles/permissions, Inertia page resolution, existing form patterns, notification/toast patterns, shared inputs, selects, switches, sliders, cards, tabs, and responsive conventions.
5. Search the entire codebase for existing Newsletter, mailing-list, campaign, subscriber, broadcast, email-delivery, article/draft, review, publishing, scheduler, queue, deduplication, AI provider, token-cost, usage-wallet, circuit-breaker, audit-log, and monitoring implementations.
6. Specifically inspect `InsightWeekly`, `DeliverInsightWeekly`, and `mail/insights-weekly` to determine their actual ownership and semantics. They are not presumed to be the Newsletter pipeline.
7. Inspect database tables/migrations, models, policies, service contracts, queued jobs, scheduler registration, provider config, usage accounting, email service, logging, and tests. Confirm whether a canonical Newsletter owner already exists outside the archive's obvious path names.
8. Create/update `PROTOTYPE_COVERAGE_AUDIT.md` with a traceability row for every screenshot section/field/option/action before implementation.
9. Produce a short architecture decision record in the audit: reuse, extend, or create each backend owner, with exact existing files and evidence. Avoid creating duplicate models, tables, services, queue infrastructure, AI clients, or email transports.

Do not begin body implementation until the audit identifies the current owners and any gaps.

## 6. Implementation requirements

### UI and layout fidelity

- Match the screenshot body exactly: content hierarchy, widths, two-column proportions, card order, spacing, typography, border/radius, colors, button sizes, active/inactive states, labels, placeholders, helper text, controls, and footer navigation.
- Reuse existing PMWaypoint shell, theme tokens, font control, and shared primitives. Do not create an independent theme or load a second font.
- Scope feature styles to a Newsletter-specific namespace/class root so they cannot leak into Insights, other admin screens, or global components.
- Do not reuse old Insights/Newsroom page bodies as a visual template.
- Make desktop match the supplied references; implement tablet/mobile adaptations without hiding fields, changing semantics, or introducing page-level horizontal overflow.
- Match all selected/unselected and alternate states, including Auto vs Manual Mode and each wizard stage.
- Do not replace the prototype with a generic settings page, generic dashboard, sidebar menu, or navigation-only shell.

### Functional behavior

- Every visible control must perform its stated action or be shown in the same position with an honest disabled/not-configured explanation when a required backend capability is absent.
- Keep one source of truth for wizard state; validate on client and server; provide loading, saved, validation, error, and retry states.
- Persist configuration through a canonical server-side owner. No production-only localStorage or hardcoded demo state.
- Mode selection must change the form and summary correctly.
- Weekly-day and specific-date scheduling must have explicit timezone semantics, validation, persisted schedule representation, and a safe server scheduler/queue path.
- Time slots must be addable/removable, unique/valid, and handled consistently with the selected timezone.
- Manual generation must create a real draft/revision in the review workflow, preserve the entered topic/focus angle, and report actual job/provider status.
- Topic chips, audience chips, region chips, source diversity and freshness settings must be stored and enforced by the backend generation pipeline.
- Deduplication must use real persisted memory and enforce the selected cooldown. Exact URL/keyword checks should run before any more expensive semantic comparison. Semantic model use and threshold must be real; if unavailable, disclose/disable that layer instead of simulating it.
- Breaking Update must be an explicitly authorized, auditable exception. It must not silently defeat safety, duplicate, or approval rules.
- Safety exclusions must be enforced server-side; do not rely on client-only chips.
- Fallback policies must have distinct, tested semantics. Evergreen fallback must produce a real valid draft when supported; skip must record a run outcome; notify-admin must use the existing notification path. Never claim a fallback happened unless confirmed.
- Confidence-gate behavior must route low-scoring content to the review queue and notify according to actual policy. Do not publish below the configured threshold.
- Editorial length, headline limit, SEO metadata and verified-live-URL rules must be enforced in the writing pipeline, not only displayed in the UI.
- Image generation must use the existing approved provider/service if available. Implement 16:9 output and the three selectable styles. Implement the cover fallback for timeouts only if there is a real fallback asset/provider; otherwise report unavailable honestly.
- Two-stage generation must be implemented as two real stages: cheap scan/dedupe first, then single-pass structured writing. Respect provider limits, token accounting and cancellation/retry policies. Do not make a fake one-call flow and label it two-stage.
- Retries, circuit breaker, monthly cap, auto-pause, token usage and cost estimates must use actual provider/accounting data. Never hardcode the reference's estimate as actual spend or imply fake precision. Keep currency and provider pricing source explicit.
- Simulate Pipeline Run must trigger a real safe dry-run or an explicitly named preview/simulation path that does not publish, send emails, mutate production subscribers, or charge unapproved external providers. Label simulation outcomes honestly and persist logs only where appropriate.
- Review Queue, Live Preview and Memory & Logs tabs must open functional, route-backed views. Audit what already exists before creating them. Do not leave them decorative.
- All privileged actions must use existing authentication, admin authorization, validation, rate limiting, audit logging and idempotency conventions.

### Backend, data, safety

- Reuse existing AI provider clients, credentials, email service, queue and scheduler, usage/cost accounting, moderation/safety utilities, review/approval/publishing services, notifications and audit logs where their semantics match.
- Do not assume existing Insights services are Newsletter services. Reuse a lower-level generic service only when the contract is genuinely shared and doing so does not couple feature-specific persistence or authorization.
- Do not add migrations, models, routes, policies, dependencies or abstractions until the audit proves they are required.
- Never put provider secrets in frontend props or source control.
- Do not send real subscriber emails or publish externally during visual tests. Use deterministic test doubles for tests, clearly distinguish them from real-provider verification, and require explicit environment configuration for external side effects.
- Do not run production migrations, alter production records, send a campaign, activate a schedule, or change provider configuration without explicit approval.

## 7. Required implementation sequence

### Phase A — Audit and traceability

- Inspect repository and worktree.
- Read root instructions, official design guidelines, and all relevant existing modules.
- Produce coverage matrix and architecture decisions.
- Identify unresolved product-label mismatch (`AI Insights Studio` in screenshot vs Newsletter feature) without renaming the existing Insights feature.

### Phase B — Architecture and contracts

- Choose the canonical Newsletter route/page/service owners based on actual repository conventions.
- Define typed frontend props and form state.
- Define server-side validation and persistence contracts.
- Define scheduler/run lifecycle, idempotency, statuses, error semantics and observability.
- Reuse existing owners; justify every new file/schema element.

### Phase C — Screenshot-faithful frontend

- Implement shared Studio header/tabs and the persistent summary.
- Implement each wizard step and alternate mode.
- Implement all visible fields, controls, validation, selected states and transitions.
- Verify exact desktop geometry before responsive refinement.

### Phase D — Backend and pipeline integration

- Persist configuration.
- Implement scheduling/manual draft generation.
- Integrate review queue and live preview.
- Implement dedupe/safety/fallback behavior.
- Implement visual generation/fallback.
- Implement two-stage generation, cost cap, retries, circuit breaker and memory/logging.
- Keep real external publishing/email behind safe authorization and explicit configuration.

### Phase E — QA and handoff

- Execute focused feature tests, project lint/type checks, static checks and production build.
- Capture application screenshots at the same desktop viewport as each reference, plus tablet and mobile widths.
- Compare screenshot-by-screenshot and correct body drift, omitted fields, font/theme mismatch, spacing errors, and CSS leakage.
- Test every control and every stage transition, including validation and failure conditions.
- Verify no changes to Insights/Newsroom behavior.
- Produce a file-by-file and test-by-test completion report.

## 8. Project commands

Use the repository's own scripts after checking `composer.json` and `package.json`. The supplied root `CLAUDE.md` documents these commands:

```bash
# Frontend checks
npm run check
npm run types:check
npm run build

# PHP checks
composer lint:check
composer types:check
php artisan test

# Project CI-equivalent, if supported in the current checkout
composer ci:check
```

Do not run auto-fix commands unless the resulting changes are understood and scoped. Do not run migrations automatically. Run focused tests first, then broader checks.

## 9. Acceptance gates

Do not mark a screen complete based only on successful compilation or route response.

| Gate | Required evidence |
|---|---|
| Visual fidelity | Screenshot comparison at matching desktop viewport for all twelve supplied references and all four wizard steps / both modes |
| Content | All headings, descriptions, labels, helper text, notes, chips and summary rows accounted for |
| Field coverage | Every visible input, option, switch, slider, chip, button, selector and step control inventoried and tested |
| State behavior | Auto/Manual, all steps, selected/unselected options, validation, loading, success and error states tested |
| Backend | Persisted configuration, real job/provider lifecycle and truthful status values |
| Safety | Server authorization, safe dry-run, idempotency, no unintended publishing/email, and auditability |
| Responsive | Desktop/tablet/mobile; no clipped fields or document-level overflow |
| Regression | Existing Insights/Newsroom routes, screens, settings and tests remain intact |
| Quality | Relevant tests, checks, build, and browser console verification pass |

## 10. Required final report

Report with evidence:

1. Exact files changed and new files added.
2. Newsletter routes, page components, controllers, services, models, tables, jobs and scheduler entries added/reused.
3. Existing backend owners reused and why each is semantically correct.
4. Per-screenshot/per-step visual coverage and field/interaction coverage.
5. Review Queue, Live Preview and Memory & Logs implementation status.
6. Actual AI providers/models used, token accounting, pricing source and limitations (no secrets).
7. Scheduling, deduplication, safety, fallback, circuit breaker and publishing semantics.
8. Desktop/tablet/mobile screenshot evidence and comparison results.
9. Exact tests/checks/commands run and their outcomes.
10. Confirmation that Insights/Newsroom remains unchanged, plus any remaining blockers or product decisions.

Never claim completion for a control or behavior that is only a static mock. Do not stage, commit, or push changes unless explicitly instructed.


## 11. Additional destinations and prototype references 07–12

The original six references cover Backend Setup. This pack adds references 07–12. They are part of the same Newsletter Studio and are mandatory, not optional follow-up work.

### Destination 2 — Review & Publish Queue (reference 07)

Reproduce the desktop two-column editor composition inside the existing Studio shell:

**Page heading and top action**
- Page title: `Review & Publish Queue`.
- Supporting copy: `Edit headlines, takeaways, prose, and SEO metadata inline before approving live.`
- `Open Live Preview` action.

**Left column — Queued & Recent Articles**
- Section title `QUEUED & RECENT ARTICLES` and an item-count indicator.
- Vertically stacked, selectable article cards.
- Each card exposes a real status badge, confidence label when available, article headline, topic/category, and relevant created/published timestamp.
- The selected card has the highlighted border/focus treatment shown in the reference.
- Visible example statuses include `Published`, `Published (Fallback Cover)`, `Ready / Published`, `Manual Draft`, and `Held: Confidence 72%`. These are examples of status presentation, not a seed dataset or a fixed status enum. Map actual server lifecycle states to these display labels; do not manufacture 11 records or fake 91%/72% confidence values.
- List count and rows must come from the authorized backend query. Support loading, empty, error, pagination or incremental loading if required by the real dataset.

**Right column — Selected article editor**
- Header status badge and confidence indicator.
- Actions in the reference order: `Save Draft`, `Preview`, `Approve & Publish`.
- `16:9 Editorial Hero Visual (No text/logos)` area with a 16:9 visual, `Regenerate Editorial Visual`, and `Test Fallback Cover` actions.
- `TOPIC BADGE` field.
- `HEADLINE` field with live character counter and configured maximum (the reference example is 80 / 85 chars; do not hardcode 85 if configuration differs).
- `SUBHEADLINE / STANDFIRST` multiline field.
- `KEY TAKEAWAYS (3 BULLETS)` as three independently editable bullet fields. Keep the three visible fields and ordering.
- `ARTICLE BODY (SEPARATE PARAGRAPHS WITH BLANK LINE)` multiline editor. Preserve blank-line paragraph separation when loading/saving; do not silently flatten the article into one paragraph.
- SEO region with `SEO SLUG` and `META DESCRIPTION`.
- `VERIFIED SOURCE ATTRIBUTION (LIVE GROUNDED URLs)` list/badge area showing domain, verification signal and freshness/last-checked metadata when available.

**Review actions and state semantics**
- Selecting a queue card loads the exact persisted article revision into the editor and marks dirty/clean state accurately.
- `Save Draft` saves the current revision and returns server-confirmed status; prevent losing edits on selection/navigation.
- `Preview` previews the current edited revision, including unsaved form changes, without publishing or exposing a public URL.
- `Approve & Publish` requires server-side permission, validation, current revision match, safety/confidence gate, and an auditable confirmation. Use idempotency to prevent duplicate publication. Never report success until the publisher confirms it.
- For already published items, retain the prototype's visible action placement/label, but make behavior revision-aware (e.g., publish an explicitly approved update) and explain state in the confirmation. Do not re-publish an unchanged revision silently.
- `Regenerate Editorial Visual` invokes the configured image service for the current draft revision. Preserve the prior approved image until the replacement succeeds.
- `Test Fallback Cover` runs the configured fallback test safely and records the result. It must not publish or mutate a live article merely to demonstrate the fallback.
- Source attribution must display only real source URLs that were actually fetched/verified. Do not invent domains, recency, or verification badges.

### Destination 3 — Live Preview (reference 08)

The screenshot shows a public-facing editorial feed rendered inside an admin-controlled preview surface.

**Preview toolbar**
- Toggle: `Insights Feed` / `Article Detail View`.
- Viewport selector: `Desktop` / `Mobile (390px)`.
- Both controls must change the actual preview composition, not just their selected styling.

**Public preview shell and feed state**
- Preserve the shown masthead structure: `PMWaypoint`, `+ INSIGHTS`, and the current date / timezone line.
- Featured lead story uses a 16:9 hero visual on the left and story metadata/content on the right at desktop width.
- Story details include topic/category badge, headline, short generated summary/standfirst, publication freshness and verified-source count, and `Read full story` action.
- Follow with section label `PUBLISHED INSIGHTS & INTELLIGENCE` and a responsive article-card grid.
- Desktop feed cards are arranged in two columns as shown. Each card includes the 16:9 artwork, category, date/freshness, headline, short summary, engagement counters where the system provides them, and `Read full story` link.
- The screenshot includes multiple visually distinct approved artwork types (editorial line illustration, abstract system geometry, architectural/diagram treatment and bar-chart treatment). Use actual stored media or generated media; do not repeat one hardcoded placeholder image for every article unless the same image is actually assigned.
- Article order, labels, images, date, engagement counts and content must be sourced from the server. Do not use the screenshot's repeated article titles as demo seed content.

**Article Detail View**
- The screenshot shows this as an available mode, but does not show its selected state. Treat the control and behavior as mandatory; treat exact inner detail-page styling as an inferred state.
- Before implementing the inner layout, inspect existing public article/detail pages and use their canonical content, accessibility, SEO and routing patterns where applicable. Keep the preview isolated from public visibility and use the currently selected article or an explicitly selected published article.
- Show the complete story with its hero, category, headline, standfirst, source attribution, paragraphs, takeaways and metadata when those fields exist. Do not create a new unrelated detail-page design.

**Desktop/Mobile preview behavior**
- Desktop mode renders the feed at its desktop content width and card columns.
- Mobile mode constrains the preview viewport to exactly 390 CSS pixels (or the available outer width on narrower devices) and renders the actual mobile breakpoint: single-column stories, legible text, non-clipped controls and no nested horizontal overflow.
- The outer PMWaypoint admin shell should remain usable and not be squeezed to 390px; only the preview canvas/device viewport changes.
- Preview controls must be keyboard accessible and announce the selected mode/viewport.

**Privacy and correctness**
- A draft preview is private to authorized editors and must not generate an unauthenticated public URL. Published preview uses the canonical published route.
- Do not expose unpublished subscriber content or private sources.
- `Read full story` opens the correct canonical article route.

### Pipeline Simulation dialog and result states (references 09–12)

The dialog is reachable from the studio's `Simulate Pipeline Run` action. It overlays the current page with a dimmed/blurred backdrop and a centered white dialog.

**Initial selection dialog (reference 09)**
- Title: `Simulate Zero-Failure Pipeline Run`.
- Supporting copy: `Choose a real-world scenario to test deduplication, fallbacks, and token savings.`
- Close (X) action.
- Four scenario cards in a 2 × 2 grid:
  1. `Normal Fresh News Run` — `Passes 30d cooldown → writes → publishes`.
  2. `Duplicate News Detected` — `Caught at 410 tok (84% match) → auto-pivots`.
  3. `No Fresh News Available` — `Triggers Step 3 Fallback seamlessly (0% fail)`.
  4. `Image API Timeout` — `Applies clean Fallback Cover without crashing`.
- Selected scenario receives the blue outline/selected surface treatment.
- Footer includes `Live Tokens:` and the current run value, `Close`, and `Run Simulation`.

**Scenario result presentation (references 10–12)**
- After a scenario is run, retain the dialog and scenario cards; add the scenario's five ordered stage/result rows beneath them.
- Each row shows the stage number, actual or scenario-fixture description, outcome icon/color, and token delta or status (`OK`) as appropriate.
- The result area uses the screenshot's visual language: green success rows, amber warning/timeout/no-fresh rows, blue informational fallback rows.
- Footer retains token usage and actions. Distinguish scenario-simulated tokens from real provider token usage; do not imply a charge or live AI call where none occurred.
- Support running a different scenario after a completed run and resetting to the initial selection state when the dialog is closed/reopened.

**Required scenario semantics**

1. **Normal Fresh News Run (reference 12):** execute the safe scenario path for a fresh verified source, cooldown/safety pass, structured editorial write + SEO result, 16:9 visual outcome, and confidence-gate decision. The screenshot example displays 430/120/1610 token deltas and a 91% score against a 75% threshold. Those are reference values, not production defaults. Use deterministic fixture values only in a clearly labelled simulation; actual runs use provider usage and computed confidence.
2. **Duplicate News Detected:** detect a real exact/semantic duplicate using the same configured dedupe code. The article must not be published again. If round-robin/auto-pivot is enabled, try an eligible alternate topic; otherwise apply the configured skip/evergreen/notify fallback. Present the actual branch taken. The card's `410 tok (84% match)` is illustrative unless generated by the tested scenario fixture.
3. **No Fresh News Available (reference 11):** represent a genuine empty result set for the configured freshness window. Apply the configured Step 3 fallback policy. The screenshot's Evergreen Practical Guide branch is one illustrated outcome; `Skip Schedule & Log` or `Notify Admin Only` must display their actual configured behavior. Do not hardcode `0% fail` as a reliability metric.
4. **Image API Timeout (reference 10):** simulate image-provider timeout and test the real configured fallback-cover behavior. If fallback is enabled and available, report fallback applied; otherwise hold/skip/notify according to real configuration. Never report successful cover application if the fallback asset/provider did not succeed.

**Safe simulation boundary**
- This dialog is a simulation/dry-run, not a live campaign action.
- It must not send newsletter emails, call a live public publish endpoint, mutate subscribers, activate schedules, or write a production published article.
- Prefer reusing the real pipeline decision services through a dry-run mode and deterministic scenario adapters/fixtures. The UI must show a clear `Simulation`/`Dry run` indicator.
- If a real external provider is intentionally invoked, require explicit operator configuration/approval, disclose likely provider cost before execution, and ensure no external publish/email side effect. Do not make this the default simulation behavior.
- Record simulation logs separately from production runs or clearly mark `run_type=simulation` so logs/metrics cannot be mistaken for real newsletter activity.
- Do not persist fixture output as an article or as real memory/deduplication history.

### Destination 4 — Memory & Logs

The earlier references do not include a screenshot for this destination, but it is a visible top-level tab and must resolve to a real functional view. Audit existing logs and persistence first. Provide actual recent pipeline runs, stage outcomes, timestamps, scenario/production distinction, token accounting source, dedupe memory records, expiry/cooldown metadata, and filter/search/pagination only where backed by actual data. Never synthesize uptime, failure rate, memory records, run results, or cost.

## 12. Naming/copy discrepancy

The product boundary is Newsletter because the user explicitly clarified it. However, the supplied reference images contain `AI Insights Studio`, `+ INSIGHTS`, `Insights Feed`, `Published Insights & Intelligence`, and `simulated-insight-*` sample slug copy. For exact screenshot fidelity, preserve the visible text in this implementation unless the user separately requests a copy/content pass. Do not use these labels as permission to edit or move the existing Insights / Newsroom module.
