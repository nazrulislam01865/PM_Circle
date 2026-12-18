# Prototype coverage audit — PMWaypoint Insights V2

## Public reader prototype follow-up (2026-12-18)

Canonical public reader reference: `PMwaypoint_Insights_Reader_Prototype.html`. Its local article records and developer notes are design and architecture references, not production data or instructions to create a second article store. The official design guideline was inspected. The six Insights documents named in the supplied AGENTS.md are absent from this checkout; the current seven documents in `docs/insights/` were read.

| Screen | Prototype element | Production mapping | Status |
|---|---|---|---|
| Feed | Heading, four tabs, search, topic, region, type, access, featured insight, sort, cards, empty state | Existing published `trend_articles` listing and bookmark endpoint; newest/oldest ordering added | Partial: region/type/access and family tabs remain disabled until canonical indexed fields and query contracts exist; first current article is featured because no editorial featured flag exists |
| Detail | Headline, summary, image, content, contents, sources, reader actions, related content | Existing published article serializer, sanitized Markdown, sections, verified sources, reactions, bookmarks, comments, related articles | Partial: contents links cover stored sections, not headings embedded in Markdown; versioned typed block JSON, charts, tables, statistics and inline source IDs have no production schema or renderer |
| Developer notes | Versioned blocks, source IDs, access, editorial release, SEO, accessibility | Current published status gate and sanitized Markdown are reused | Backend decisions needed for approved immutable revisions, block schema, verified citations and entitlement; no prototype local storage or synthetic data used |

Field/control traceability: feed has 4 tabs (2 server-backed, 2 disabled), search (backed), topic (backed), region/type/access (visible disabled), sort (backed), bookmark (backed), pagination (backed); detail has back link, bookmark/reaction/share/comments (existing system), section contents links and source links (backed when data exists). No matched desktop/tablet/mobile screenshots were captured in this follow-up, so visual fidelity is unverified. `npm run types:check`, PHP syntax check and `git diff --check` passed. The pre-existing deleted interactive prototype and untracked reader prototype were preserved.

### Details renderer correction

Approved article Markdown is now converted on the server to a versioned reader document (`schemaVersion: 1`) containing ordered heading, paragraph, list, quote, table, code and image blocks. The details page renders these blocks through one reusable component and derives article contents links from their headings. This uses the existing approved `trend_articles` publication gate and the existing sanitized Markdown conversion. A parser smoke check covered heading, paragraph, list and table order; TypeScript and PHP syntax checks passed. It is a transitional contract: AI still returns Markdown, not structured block JSON, and the existing generation schema has no structured chart/statistic/callout data, stable per-claim source IDs, or versioned media asset references. Those block types cannot be claimed complete. No viewport screenshots were captured.

### Validated AI sections retained at release

The current AI writer already returns ordered structured sections and source IDs. After the existing article template validates them against approved evidence, the new `readerDocument` keeps their order, text, source IDs, and optional key takeaway in the article's existing presentation JSON. Reader delivery checks every stored source ID and URL against the current canonical article-source relationships before using the document. Human edits to AI Markdown invalidate that document so stale blocks cannot appear beside revised prose; legacy and edited articles use the sanitized Markdown adapter. The source list and inline section references link to the existing verified source records. This avoids a second AI call, duplicate persistence, and synthetic chart or statistic blocks.

Tests: `tests/Unit/InsightReaderDocumentTest.php` passes (3 tests, 6 assertions), covering order, source rejection, removal of unexpected HTML, and legacy conversion. Both `InsightUnifiedArticleCheck.php` and `CareerTrendArticleTemplateCheck.php` pass after loading the reader document class in their standalone harnesses. PHP syntax and diff checks passed. A later full TypeScript check was interrupted after an unusually long run with no output; the earlier check passed before the last SEO edit. The AI writer still cannot emit the richer chart/table/statistic/image data described in the prototype; source IDs currently attach to each AI section rather than each individual claim. Matched viewport screenshot QA remains open.

Generated: 2026-12-17  
Last updated: 2026-12-17

## Screen inventory (from prototype + navigation reference)

| # | Screen | Route/State | Visual | Body | Fields | Interaction | Backend | Status |
|---|--------|------------|--------|------|--------|-------------|---------|--------|
| 1 | Dashboard | `/admin/ai/insights/dashboard` | Pending screenshot comparison | ✓ | 4 stats, full-width portfolio target, review table, recent table; configuration card removed per user request | ✓ | Real data; portfolio counts limited to five recent articles | **Partial visual QA** |
| 2 | Create Insight | `/admin/ai/insights/create` | Pending screenshot comparison | ✓ | 6 method buttons; topic from active career trend master data; family/type/access/geography/quantity visible with unsupported choices disabled; URL and document inputs visible but disabled; manual fields in article editor | Partial | Automatic, topic-guided, and instructions modes submit to the existing draft endpoint; manual opens the existing editor; URL and document ingestion blocked | **Partial: backend gaps** |
| 3 | Articles | `/admin/insight-reports` | ✓ | ✓ | Search, status filter, article table, pagination, delete | ✓ | Real data (trend_articles) | **Complete** |
| 4 | Review Queue | `?list=review` | Pending screenshot comparison | ✓ | Draft title, status, quality score, created date, review action; review-only server pagination | ✓ | Real editorial drafts | **Partial visual QA** |
| 5 | Article Editor | `/{id}/edit` | ✓ | ✓ | Headline, summary, body (Markdown), topic, slug, media uploads, sections, sources, evidence ledger, approval checklist, release controls | ✓ | Real data (save/publish) | **Complete** |
| 6 | Generation Runs | `?section=operations&view=runs` | Pending screenshot comparison | ✓ | Run table with recorded status, cost, error code, created date, expandable details; no synthetic stage timeline | ✓ | Real data (ai_requests); mode and stage history unavailable | **Partial backend/visual QA** |
| 7 | Publishing Calendar | `?view=calendar` | ✓ | ✓ | Scheduled slots table with timezone | ✓ | Real data | **Complete** |
| 8 | Accuracy Reports | `?view=accuracy` | ✓ | Stub | Report table placeholder | — | **Gap**: no backend store | **Blocked** |
| 9 | Monitoring | `?view=monitoring` | ✓ | ✓ | Readiness checks, cost ledger, portfolio breakdown, diagnostics | Partial | Partial (config status) | **Complete** (cost/engagement need live pilot) |
| 10 | Configuration (9 sections) | `?section=setup` | ✓ | ✓ | ~180 fields across 9 sections, secondary tab navigation | ✓ | Partial save (~10 fields have backend contracts) | **Complete** (enhanced V2 controls partial) |
| 11 | Subscribers | `/subscribers` | ✓ | ✓ | Search, table, pagination | ✓ | Real data (trend_subscribers) | **Complete** |
| 12 | Reported Comments | `/comment-reports` | ✓ | ✓ | Report table, approve/reject actions | ✓ | Real data (trend_comment_reports) | **Complete** |

## Navigation

- **Primary tabs**: 11 Newsroom tabs rendered as horizontal scrollable tab strip ✓
- **Configuration secondary tabs**: 9 sections as button tab strip ✓
- **Keyboard accessibility**: role="tablist", aria-selected, aria-current ✓
- **Responsive overflow**: Horizontal scroll on narrow viewports ✓
- **Icons**: Lucide React icons per tab ✓

## Configuration section field coverage

| Section | Prototype Fields | Rendered | Saveable | Gap |
|---------|-----------------|----------|----------|-----|
| 1. Editorial Profile | 13 | 13 | ~3 | Audiences, portfolio balance display-only |
| 2. Topics & Article Types | 10 + tables | 10 | 1 | Topic/type CRUD needs dedicated endpoints |
| 3. Research & Evidence | 22 | 22 | 4 (RSS, domains, similarity, lookback) | Advanced prompts display-only |
| 4. AI Connections & Budgets | 25 + provider panel | 25 | 1 | Task routing panel needs provider management UI |
| 5. Writing & Presentation | 16 | 16 | 1 | Block types, emphasis display-only |
| 6. Quality & Approval | 13 | 13 | 0 | Rubric weights, checklist management need endpoints |
| 7. Images & Media | 16 | 16 | 1 | Visual direction, dimensions display-only |
| 8. Publishing & Access | 25 | 25 | 4 (frequency, timezone, lead hours, enabled) | Schedule controls partial |
| 9. Diagnostics & Monitoring | 11 | 11 | 0 | Test fixtures, activation toggles need endpoints |

## Honestly documented gaps

1. **Accuracy Reports**: No backend data store or editorial resolution workflow exists. Screen shows honest blocker message.
2. **Configuration save contracts**: ~170 of ~180 fields are rendered but cannot be saved because no approved backend persistence contract exists. Each field shows an explicit "no approved production persistence contract" notice.
3. **Cost ledger**: Provider costs are recorded per run but billing reconciliation requires provider account access.
4. **Document upload mode**: No backend document ingestion endpoint. Mode shows honest warning.
5. **Enhanced V2 field controls**: Prototype's weights editor, dimension controls, list reorder, provider task routing panel are shown as display/disabled controls with explanatory notices.
6. **Reader engagement metrics**: Need live pilot instrumentation.

## Backend services used

- `CareerTrendSettingsController` — settings CRUD, dashboard, create page data
- `CareerTrendWorkspaceController` — generation admission (CareerTrendResearchQueue), retry, cover preview
- `TrendReportController` — article CRUD, subscribers, comment reports
- `AiExecutionService` / `AiGateway` — AI provider abstraction
- `AiEditorialService` — editorial draft management
- `TrendAiConnection` — provider connection management
- `InsightFeedIngestion` — RSS/feed source ingestion
- `CareerTrendResearch` / `CareerTrendGeneration` — research + article generation
- `CareerTrendCoverWorkflow` — cover image generation
- `CareerTrendSchedule` — scheduling

## Files changed

### New files
- `resources/js/pages/admin/InsightsCreate.tsx` — Create Insight with 6 generation modes
- `docs/insights/PROTOTYPE_COVERAGE_AUDIT.md` — This audit

### Modified files
- `resources/js/components/admin/insights/InsightsShell.tsx` — Rebuilt: sidebar → tab strip
- `resources/js/pages/admin/InsightsDashboard.tsx` — Updated to new shell
- `resources/js/pages/admin/InsightsOperations.tsx` — Updated to new shell
- `resources/js/pages/admin/InsightsConfiguration.tsx` — Updated to new shell with InsightsBadge
- `resources/css/pm-insights-experience.css` — Complete rewrite for tab-based layout
- `app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php` — Added create() method
- `routes/application.php` — Added create route

### Pre-existing files (already using InsightsShell)
- `resources/js/pages/admin/TrendReports.tsx` — Articles screen
- `resources/js/pages/admin/TrendReportEditor.tsx` — Article editor
- `resources/js/pages/admin/InsightSubscribers.tsx` — Subscribers
- `resources/js/pages/admin/InsightCommentReports.tsx` — Reported comments

## Build status

- TypeScript: 0 errors ✓
- Vite build: Success ✓

## Editorial Profile and Topics & Article Types follow-up (2026-12-18)

| Screen | Body/field coverage | Visual QA | Data/interaction |
|---|---|---|---|
| Editorial Profile | Guardrails, profile fields, policy controls, advanced disclosure present; target readers now uses a compact disclosure | CSS adjusted for prototype field spans; screenshot comparison still pending | Existing settings snapshot saves fields; non-native prototype option defaults remain configuration metadata |
| Topics & Article Types | Topic and type tables, topic management, article type controls, advanced disclosure present | Table sizing adjusted; screenshot comparison still pending | Topic/type rows now come from active central master data. Add actions open the master data editor. Local row settings save in the existing settings snapshot; family options come from central master data. Word ranges are configuration values, not master data columns. |

No matched viewport screenshots were captured in this follow-up. Visual parity remains unverified. No field-by-field browser interaction pass was performed. The master data migrations in the current worktree must be applied in the target environment before rows appear.

## Research, Writing and Quality configuration follow-up (2026-12-18)

| Stage | Visible prototype body | Field traceability | Data and behavior | Visual evidence |
|---|---|---|---|---|
| Research & Evidence | Discovery controls, Freshness and sufficiency, advanced settings | All 28 section keys remain rendered; 11 advanced fields are collapsed | Select and multi-select choices read active `insight_cfg_*` master data; configuration snapshot persists edits | Screenshot comparison pending |
| Writing & Presentation | Main writing card, Editorial presentation, Reader presentation, advanced settings | All 23 section keys remain rendered; 2 advanced fields are collapsed | Select and multi-select choices read central master data; configuration snapshot persists edits | Screenshot comparison pending |
| Quality & Approval | Quality card, role mapping, checklist, Approval workflow, advanced settings | All 16 section keys remain rendered; 4 advanced fields are collapsed | Role choices read the application role directory; option dropdowns read central master data. Role mapping is draft metadata and does not change live permissions | Screenshot comparison pending |

The old generic card split and duplicate save footer were removed for these stages. Each visual pair now has a stable grid row. Multi-select options are overlaid so opening them does not change field alignment. The local PostgreSQL migration `2026_12_18_000003` was applied; the earlier topic/type migrations were already applied. Browser screenshot and interaction verification could not be performed because browser control was not available in this session.

## Images, Publishing and Diagnostics follow-up (2026-12-18)

| Stage | Screen/field coverage | Layout and interaction | Backend gap |
|---|---|---|---|
| Images & Media | 23/23 field keys represented across main card, Visual direction, advanced disclosure | Stable paired rows; labeled width/height; conditional overlay font | Image route and native dimensions remain read-only; draft settings do not activate generation |
| Publishing & Access | 32/32 field keys represented across Scheduling, Access and feed, Reader features cards | Stable rows; weekdays appear for Weekly; list and multi-select controls remain in prototype positions | Entitlements remain draft references; no change to live schedule or premium enforcement from draft save |
| Diagnostics & Monitoring | 11/11 field keys represented across Activation readiness, diagnostics card, advanced disclosure | Readiness list first; performance target inputs and offline fixture list visible | Activation and export disabled until production contracts exist; role and provider tests not fabricated |

Active select and multi-select choices for these stages are served from the existing master-data table. The local PostgreSQL migration `2026_12_18_000004` was applied. No matched viewport application screenshots or browser interaction capture were possible in this session; visual fidelity is still unverified.
