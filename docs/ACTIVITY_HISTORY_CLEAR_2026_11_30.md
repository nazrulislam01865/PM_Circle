# Activity history clear and administrator audit

## Scope
The existing member Activity Log and membership entitlement are unchanged. Clear history now opens a shared Radix dialog, requires case-sensitive `CLEAR`, blocks paste/drop, and returns the refreshed first page with the history-cleared marker. It resets the filters to All activity types / All dates / Newest first. The server validates the word independently of the browser. CSRF and per-member throttling remain enabled. The request UUID makes retries idempotent; intentionally separate confirmed clears create separate events.

## Storage and access
- `member_activity_visibility` is still a presentation checkpoint, not a deletion mechanism. `boundary_ids` contains IDs of the ordinary activities already present in the cutoff second; it distinguishes new entries created in that same second without scanning or copying old history into a second table.
- `activity_audit_events` stores append-only history-clear and post/comment deletion events (actor, member, target ID and timestamp). Clear and its audit event commit together. The existing post/comment soft-deletion lifecycle and report-resolution notifications remain in place; deletion and audit recording share a transaction.
- The migration backfills the latest retained clear checkpoint per member. Earlier clear actions and historical deletion actors cannot be reconstructed reliably and are not invented.
- `/admin/audit-log` is read-only and uses the existing active, verified administrator middleware. The global event list is cursor-paginated. Select a member by ID (or click the member link in an event) to see original activity from retained domain records independently of the member checkpoint, including soft-deleted posts/comments. This is not a new immutable event stream for all unrelated domain activity; data already hard-deleted or removed by other operations cannot be reconstructed. No member-facing endpoint can remove audit rows.
- Do not roll back the audit migration on a populated installation without preserving the audit data. No production data has been modified by preparing this package.

## Verification
Run `php artisan migrate`, `php artisan optimize:clear`, `npm run types:check`, `npm run build`, then `php artisan test --filter=MemberActivityLogTest` and `php artisan test --filter=CommunityReportWorkflowTest` on an isolated testing database. Run `node --experimental-strip-types --test tests/Regression/activityHistoryClear.test.mjs tests/Regression/activityLogPostgresContract.test.mjs tests/Regression/activityLogUiGuideline.test.mjs` for static contracts.

The implementation was checked with PHP lint, TypeScript transpilation, CSS parsing, static regression checks and isolated Chromium views with mocked responses. The archive does not include installed Composer or npm dependencies; Laravel integration tests, PostgreSQL execution and the production build require verification on the target environment. Do not deploy stale compiled assets.
