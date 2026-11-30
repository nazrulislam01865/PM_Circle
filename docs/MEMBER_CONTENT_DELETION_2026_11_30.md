# Member content deletion

Base: Archive 2(2).zip. Scope: member-owned community posts, comments/replies, daily challenge answers, and their necessary audit and visibility integrations.

## Behavior
- Post and answer deletion require exact uppercase DELETE in both UI and server validation. Paste/drop are blocked in the UI; the server verifies the string (it cannot establish how a client entered it). The destructive button is explicit, disabled until valid, and protects against concurrent submissions. Comment deletion needs one explicit confirmation click.
- The shared DeleteContentDialog uses the existing Radix dialog, guide buttons, form controls and destructive-dialog styling; a centralized width token is added. Errors preserve the dialog and input.
- Posts are soft-deleted through ActivityAudit. Their discussion is inaccessible in member views but remains stored. Member-owned root comments are soft-deleted with a retained-thread marker; approved replies remain visible and the root becomes a redacted placeholder. If the last visible reply disappears, the placeholder disappears. Deleted root reactions are not displayed. Existing moderation-driven branch removal is not changed. The projection transition and reconciliation source queries count visible replies without counting the deleted root.
- Challenge answers are soft-deleted; their own answer, feedback and attached discussion disappear together from normal views. Reply records are retained. New answers use existing open/expired and contribution policy. Deleted roots cannot accept new replies or reactions. New AI review admission/recovery excludes deleted answers; in-flight provider work is not cancelled and can retain an audit review, but cannot republish the deleted answer. Previously earned achievements are not revoked by this action.
- Deletion events and original retained records remain available to the existing administrator audit trail. No hard deletion or data rewriting is introduced by these member flows.

## Database/deployment
Apply 2026_11_30_000004_preserve_deleted_content_threads.php (additive comment marker and scenario response deleted_at). Back up existing database and preserve .env and uploaded media. Deploy code and migration together during a coordinated release. Rebuild frontend assets: the archive's existing prebuilt assets are from the input project. Restart queue workers after deployment.

```
php artisan migrate
php artisan optimize:clear
npm run types:check
npm run build
php artisan queue:restart
php artisan test --filter=MemberContentDeletionTest
php artisan test --filter=EngagementImplementationTest
php artisan test --filter=MemberActivityLogTest
php artisan test --filter=CommunityReportWorkflowTest
php artisan test --filter=ScenarioDiscussionReplyTest
```

## Verification
PHP syntax lint, TypeScript syntax/transpilation, CSS parsing and 23 targeted existing static regression assertions passed. Actual updated dialog component rendered with supplied built React/Radix modules and mocked HTTP responses at 320, 390, 768 and 1440px (12 combinations); exact input, cancellation, paste prevention, error and retry were checked. Full TypeScript type-check, production build and Laravel integration tests are not verified here: vendor/node_modules and PDO database drivers are absent. New feature tests cover authorization, exact confirmation, preserved threads and counters, audit events, answer deletion and expiry. One existing source assertion was updated to reflect the real count minus locally confirmed deletions; prior owner-deletion feature tests now send the required confirmation.
