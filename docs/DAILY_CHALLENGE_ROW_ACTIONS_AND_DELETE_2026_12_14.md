# Daily Challenge: icon actions and deletion

Base: Archive 6(2).zip. This update reuses the existing Insights ReportRowActions / ReportRowAction component and the existing admin access registry. Only challenge-list row actions are converted to icons; toolbar and review forms remain intact.

- Drafts and Failed share the draft deletion endpoint; Published (including closed challenges) uses the published deletion endpoint. Both are DELETE operations and require daily.view plus daily.delete for delegated staff. System Admin retains unrestricted access. Existing staff roles do not automatically acquire the new permission.
- Deletion uses the existing status fields (`deleted`), not a destructive database delete. Drafts and published/closed challenges are filtered from the relevant lists. Public scenario detail, interactions and cover routes already restrict status to published/closed. Direct expiry editing cannot restore a deleted scenario. AI requests, reservations, member responses, files and audit records are preserved. The publication slot remains reserved; deletion does not trigger replacement generation. Existing run history continues to include retained records.
- Draft removal is blocked during active generation or cover work. Unknown provider outcomes can be hidden without modifying accounting or sending new AI requests. Published deletion checks the associated source draft for active cover work. Deletion and publication serialize using the existing settings lock. No schema migration or new dependency is required.
- Row actions: review/details, edit, release, image generation/retry, generation retry, view published challenge and delete, as applicable. Confirmation uses the same native confirmation pattern as the Insights reports list. Tooltips and accessible labels use the shared component.

## Verification

PHP syntax: 6 changed PHP files passed. TSX syntax transpilation passed. Both new named route permissions validated against config. Daily Challenge static regression suite: original archive 63 passed, 13 failed (76); updated archive 65 passed, 13 failed (78). Five existing source-contract assertions updated to match the icon component and deleted-cover exclusion; the 13 original failing test names are unchanged. New deletion source-contract tests passed. New Laravel feature tests cover drafts, failed, unknown, active work, published/closed, retained responses and staff permissions, but could not be executed because Composer dependencies and PHP database extensions are unavailable. Full TypeScript checking, production build and browser rendering not executed.

## Deployment

Apply the changed files to the latest project. Run `php artisan optimize:clear`, `php artisan test --filter=DailyChallengeDeletionTest`, `php artisan test --filter=StaffAccessTest`, `npm run types:check`, and `npm run build`. Review the new Daily Challenge Delete permission for any staff roles that require it. Do not deploy until runtime checks pass. The full source ZIP excludes stale frontend build and runtime logs/cache/devtools snapshots; build locally before deployment.
