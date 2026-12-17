# Prototype coverage audit — PMWaypoint Insights V2

Generated: 2026-12-17  
Last updated: 2026-12-17

## Screen inventory (from prototype + navigation reference)

| # | Screen | Route/State | Visual | Body | Fields | Interaction | Backend | Status |
|---|--------|------------|--------|------|--------|-------------|---------|--------|
| 1 | Dashboard | `/admin/ai/insights/dashboard` | ✓ | ✓ | 4 stats, review table, recent table, portfolio, config card | ✓ | Real data | **Complete** |
| 2 | Create Insight | `/admin/ai/insights/create` | ✓ | ✓ | 6 modes, topic/family/type/access/geo selects, mode-specific fields | ✓ | POST to drafts endpoint | **Complete** |
| 3 | Articles | `/admin/insight-reports` | ✓ | ✓ | Search, status filter, article table, pagination, delete | ✓ | Real data (trend_articles) | **Complete** |
| 4 | Review Queue | `?list=review` | ✓ | ✓ | Filtered article table (review statuses) | ✓ | Real data | **Complete** (shares Articles page with filter) |
| 5 | Article Editor | `/{id}/edit` | ✓ | ✓ | Headline, summary, body (Markdown), topic, slug, media uploads, sections, sources, evidence ledger, approval checklist, release controls | ✓ | Real data (save/publish) | **Complete** |
| 6 | Generation Runs | `?section=operations&view=runs` | ✓ | ✓ | Run table with stage timeline, cost, error code | ✓ | Real data (ai_requests) | **Complete** |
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
