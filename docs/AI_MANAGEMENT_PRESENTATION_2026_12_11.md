# AI Management presentation refresh

Baseline: Archive(7).zip. No AI execution, routing, credit calculation, permission, or schema changes.

- AI Overview: saved credential health cards first; activity/budget and routing tabs; setup guide collapsed. Cards show the latest saved test and feature assignments, not real-time uptime. No provider calls on load.
- Health & Monitoring: connection cards, health events, request failures and failure guidance separated into tabs. Log tabs query only their own dataset; 15 rows per server page, newest first.
- Audit Logs and usage-report audit history: 15 rows per server page; total, record range, page numbers, previous/next and empty state. Usage audit loads only when its report is selected.
- Feature Configuration: searchable routing table with 10 rows per page; separate instructions tab. Existing prompt editing and legacy lesson anchor preserved. No change to configuration actions.
- AI usage: shared tab design, concise Plus/Pro cards with expandable existing monthly credit forms, separate usage/audit/consistency reports. Existing initial plan tab and direct Course AI limits link preserved. Aggregated provider and feature usage use local pagination (10 rows) over bounded data.
- Shared CSS uses existing design tokens; long diagnostic explanations are separate from short status badges. On small devices tabs and wide tables scroll within their own containers.

## Apply

From project root: unzip the patch, run `npm run types:check && npm run build:ssr`. No migration. Use `php artisan view:clear` if needed. Do not flush shared provider cache solely for this UI update. Deploy backend controller changes and frontend assets together.

## Verify

`node --experimental-strip-types --test tests/Regression/aiManagementPresentation.test.mjs`

`vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiManagementPresentationTest|AiWorkspaceTest|AiUsageDashboardTest'`

Confirm isolated test DB first. New integration test verifies actual pagination, protected routes, metadata-only results, and zero outbound provider requests from browsing. Full runtime tests, complete type-check/build, and browser application verification were not run because dependencies were unavailable; Chromium layout fixture could not be verified in this environment. 7 TSX syntax checks, 3 PHP syntax checks, 2 CSS parse checks passed. Selected comparison: 52 original checks, 43 passed / 9 failed; updated 58 checks, 49 passed / 9 failed. The same 9 test names fail. Six new static checks passed. Existing static tests whose navigation contracts changed were updated, not disabled.
