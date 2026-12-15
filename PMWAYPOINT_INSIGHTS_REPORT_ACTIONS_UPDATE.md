# Insights report actions and editorial template enforcement

Source: Archive 5(1).zip. Scope: Insights report lists and generation contract only.

- Reports toolbar now contains only Generate test report. The action reuses the existing idempotent generation endpoint and opens the newly admitted private draft review page. Review queue uses the same label and its existing immediate queued row. Failed reports retain row-level retry; run history retains its refresh action. Manual report creation route is preserved but its toolbar button was removed as requested.
- Reports, review, failed and run-history rows use shared compact icon actions with accessible labels and native hover titles. Existing permissions, confirmation dialogs, release conditions and retry guards are unchanged. Reported comments remains accessible through the Insights sidebar; Subscribers and Page settings remain in their existing navigation areas.
- New test and scheduled drafts already obtain the current template through CareerTrendSettings::get(). The new contract no longer appends the legacy published prompt as additional guidance; the saved editorial instruction is authoritative within the mandatory schema, evidence and safety contract. The server enforces 400–600 body words and an evidence-linked takeaway for prototype drafts even if a stale article-length value reaches validation. Explicit admin retries of old research-backed drafts use the current template while retaining the existing evidence policy. Previously published articles and automatic research-backed retries of pinned legacy requests remain compatible. This does not rewrite historical reports.
- No new endpoints, database tables, migrations, packages or queries introduced by this update. Test drafts use existing AI requests and may incur provider charges. No live provider requests or deployment were performed.

## Changed implementation files

- resources/js/pages/admin/TrendReports.tsx
- resources/js/components/admin/career-trends/ReportRowActions.tsx
- resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx
- resources/js/layouts/admin/AdminLayout.tsx
- resources/js/pages/admin/InsightCommentReports.tsx
- resources/css/pm-career-trend-settings.css
- app/Domain/Careers/Services/CareerTrendSettings.php
- app/Domain/Careers/Services/CareerTrendResearchQueue.php
- app/Domain/Careers/Services/CareerTrendArticleTemplate.php
- app/Domain/AI/Services/AiGateway.php
- app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php

## Verification

- 18 focused Node source regression checks passed, including four new checks in insightsReportActions.test.mjs.
- 20 existing native PHP scheduling/source-policy checks passed.
- 9 new editorial fixture checks passed with a temporary ASCII-only substitute for absent mbstring functions (not included in deliverable). The native execution passed the first three settings assertions, then stopped on missing mb_strtolower. The test file requires the actual mbstring extension in normal use.
- 6 representative browser layout checks passed using actual project stylesheets at widths 320, 768 and 1440px for three and four row actions; mobile used touch sizing. These do not execute the full React application.
- Five changed TypeScript files passed syntax transpilation; five changed PHP implementation files and the new test passed php -l.
- Full Laravel integration, native editorial fixture execution, TypeScript type checking, production build, real provider generation and exact in-app layout verification remain unverified because installed project dependencies, mbstring and a configured test database/provider are unavailable here.

## Local verification

Run `php tests/Regression/InsightCurrentTemplateCheck.php`, `php tests/Regression/InsightPrototypeScheduleCheck.php`, `npm run types:check`, `npm run build`, `php artisan optimize:clear` and `php artisan queue:restart`. Verify Generate test report with a configured AI connection and eligible evidence. Do not overwrite environment settings, production storage or database. Rebuild assets; compiled assets and runtime caches are excluded from this source archive.
