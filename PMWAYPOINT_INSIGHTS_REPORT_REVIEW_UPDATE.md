# Insights report review and source controls

Based on Archive 4(1).zip and the supplied prototype. Existing application design tokens and admin form, switch, checklist and tab components are reused.

## Changes
- Reports opens the Reports tab. Review & publishing and Failed are adjacent tabs. The former Setup review URL redirects to the report workspace. Run history stays in Setup.
- The review action opens a full page (`/admin/ai/insights?section=reports&list=review&draft=ID`), respecting the existing application URL prefix. It shows the saved headline, status, actual self-assessment when available, manual editorial checklist, content preview, full sanitized article body, citations, publication mode/date and audience. Edit, regenerate, approval, release and cover actions retain the existing APIs. Review edits require saving before approval. Active draft details refresh without polling the list or overwriting edited content or selections.
- Sticky right-aligned actions in review, report editor and source/model settings; unsaved review changes receive confirmation when leaving via the report tabs or Cancel.
- Confirmed delete actions mark reports and inactive unpublished drafts `deleted`, preserving sources, comments, bookmarks, slot identifiers, audit and AI request history. Deleted reports are unpublished and absent from the public and admin listing; the article editor rejects them. Deleted drafts do not return to the active or failed queue; audit-only details remain accessible from run history. Active/reconciling AI work and active/unknown cover jobs cannot be deleted. Run history is intentionally retained for cost accounting and reconciliation. No database schema change is required; no destructive operation was performed against any live database.
- One shared Automatic Web Crawling & RSS Feeds switch. Turning it on enables provider-backed web research. Optional publisher RSS/Atom URLs enable feed ingestion when saved; empty URLs use web research only. Turning it off disables both methods without discarding configured feed URLs. A legacy RSS-only configuration becomes unified web + RSS when the source settings are saved. The crawl frequency controls RSS fetching only, not web research. Existing feed restrictions, source testing and advanced safeguards remain.
- No new packages or periodic list queries. Deletion uses a transaction, row lock, status/request guard and audit entry only on explicit action. The existing scheduler and publication validation remain authoritative.

## Verification
- 40/40 Insights source/regression tests passed (including 18 focused admin/schedule/review checks).
- 20/20 PHP scheduling/source-policy assertions passed.
- 9 changed TSX files passed TypeScript syntax transpilation; 5 changed PHP implementation files plus the new feature test passed PHP lint.
- Six isolated responsive layout checks using the actual stylesheets at widths 320, 768 and 1440 verified sticky actions and no horizontal overflow (review and source forms). These are fixture checks, not live application or pixel-level prototype validation.
- Added `tests/Feature/Trends/InsightReportReviewTest.php` for authorization, deep-linked review, active job protection, deletion, retained audit/bookmarks and list exclusion. Cannot execute here: Composer dependencies and a test database are absent. Full TypeScript type-check, production build, full Laravel integration and live provider testing remain required locally.
- Compiled frontend output, generated caches and Inertia devtools runtime snapshots excluded from delivery. Preserve existing .env, production database and uploaded media. Run `npm run types:check`, `npm run build`, `php artisan optimize:clear`, and run the new feature test against a separate test database. No new migration.
