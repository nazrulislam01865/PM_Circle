# Community reporting and moderation update

## Installation

Use this project over the matching Archive 3 source. Preserve the existing `.env`, application key, database and uploaded files. Install the locked dependencies if needed. Back up the database, run `php artisan migrate`, regenerate frontend assets with `npm run build`, and clear/rebuild application caches. Restart the queue workers after deploying PHP changes. Do not roll back the report migration after new reports or decisions have been saved without exporting them first.

## Moderation credential

`POST_CHECK_KEY_DENIED` means the configured feed moderation provider rejected the credential (HTTP 401 or 403). The new source handles this as a failed private check, not a successful publication or a member-facing HTTP 500. The update does not grant permissions to a provider credential. In the admin AI Workspace, verify the credential assigned to Feed Moderation, and test it under Feed Moderation AI settings. The Omni path needs access to the Moderations endpoint. For an environment-backed credential, the slot uses `OPENAI_POST_CHECK_API_KEY`. An explicit workspace assignment can override it. Use a dedicated valid credential, clear cached config and restart workers after changing configuration. Only retry private posts after the connection test succeeds. Do not disable mandatory checks to hide the error. If clean posts should publish immediately after a successful check, select the existing Publish clean posts automatically setting instead of Hold clean posts for review.

A real queue (database or Redis) is recommended rather than running moderation synchronously in the HTTP request. A local database queue worker can consume `ai-editorial,default`. Set the retry interval above the worker timeout. Do not change the production queue connection blindly.

## Scope

- Owner-only Private tab on both feed surfaces, with keyset navigation, status labels, retry and deletion. The former restricted URL remains accepted as an alias.
- Published post reporting remains integrated with the existing reporter-only hide behavior. Post and comment ownership is enforced on the server. Comments/replies have report/delete menus, and reports use a shared confirmation notification.
- Administrator report list has Pending review/Resolved filters, content preview and Keep/Delete with a required reason. Pending reports for the same target are resolved together, and reporters receive durable, deduplicated in-app notifications. AI pre-publication review remains separate.
- Notification items have their decision title, reason and date, with All/Unread filters. The existing member header/sidebar/footer remain in place. The notification page does not load the home dashboard's separate right-hand profile/reward summary.
- The migration extends `post_reports` for optional comment targets and decision reasons. Existing records are preserved. The source supports PostgreSQL and the project's SQLite test database.

## Verification

Changed PHP files were syntax-checked, changed TS/TSX files transpiled, and four targeted static regression checks passed. New and updated Laravel feature tests are supplied but not executed here: the archive does not include installed Composer or npm dependencies. Full TypeScript checking, production build, migration execution, real provider calls, and browser/end-to-end verification remain required before deployment.

Recommended local checks:

```
php artisan test --filter=CommunityReportWorkflowTest
php artisan test --filter=PostOmniModerationTest
php artisan test --filter=CommunityDirectoryParityTest
npm run types:check
npm run build
```
