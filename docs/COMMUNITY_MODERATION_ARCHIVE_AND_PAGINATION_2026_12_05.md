# Community moderation: report approvals, archive and paginated lists

## Behavior

- Pending reports hide content only from the reporting member, as before.
- `approve_report` archives the target through the existing transactional soft-delete and activity audit lifecycle. All pending reports for that target are resolved, and existing decision notifications are sent. `dismiss_report` keeps published content visible (except independent personal hides). Existing `approve`/`keep` and `reject`/`delete` API aliases retain their previous content-oriented meanings for cached clients. Publication and safety-review actions retain their existing meanings.
- The Archived content tab is read-only. It shows a single row per soft-deleted target with a confirmed removal report and a matching deletion audit record. A member's own deletion is not shown as an administrator removal. Historical removals without an audit record are still available in Resolved reports but cannot be attributed reliably in the archive. No hard deletion or restoration feature is added.
- The active queue is queried alone, with server pagination (10, 20 or 50 rows, default 20). Pending, resolved and archived reports support all/post/comment filters. Both safety-review queues are also paginated. The administrator can open the full preview without a second detail request. Mobile uses a stacked layout.
- Original records and attachments remain in their existing storage. Standard application feed, detail and media routes continue to enforce soft-delete visibility; the existing deployment rule blocking direct `/storage/post-images/` and its image variants must remain active. Direct static file access must not bypass the application media controller. For Nginx, use `location ^~ /storage/post-images/ { return 404; }` in the site server block. Apply equivalent protection on other web servers. Existing previously downloaded content cannot be recalled.

## Deployment

Overlay the changed files or use the full source archive while preserving `.env`, the database, uploads and installed dependencies. This change does not introduce a new migration; earlier required migrations must already be applied. Run:

```sh
php artisan optimize:clear
php artisan migrate:status
php artisan test --filter=CommunityReportWorkflowTest
npm run types:check
npm run build
```

For production, after successful testing, deploy PHP and the regenerated assets together, and rebuild caches and restart existing queue workers as appropriate. The full archive retains Laravel runtime directory placeholders and excludes stale compiled frontend output.

## Verification

PHP syntax and TSX transpilation checks passed. The existing mobile shared component and activity history regression suites passed 10/10 tests. New feature tests cover approval, dismissal, reporter visibility, archived media access, deduplication, filtering and pagination. Laravel runtime tests, full TypeScript checking, browser checks, and production frontend build were not executed because Composer and installed project dependencies are unavailable here.
