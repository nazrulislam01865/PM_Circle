# Community report moderation update

## Behaviour

- A valid member report stores its selected reason, optional details (required for Other), reporter and time in the existing `post_reports` table. The pending report itself is the source of truth for personal visibility.
- Pending reports hide posts, comments and replies only from the authenticated reporting member. Other members and the author continue to see published content. A reported root hides its reply branch for that reporter only. Existing independent personal hides remain separate. Global engagement totals are intentionally unchanged until content is rejected.
- Admin > Community moderation > Pending review (`/admin/post-reports`) displays the original content, attachment, author, reporter and reason. Approve resolves the pending reports so the content returns to the reporting members’ views unless independently hidden; original publication time and unrelated safety holds are preserved. Reject uses the existing audited soft-delete operation. A decision reason is mandatory, all pending reports for that target resolve together, and reporters receive the existing in-app notification. Resolved history remains available. The old `keep`/`delete` API values remain compatible.
- Repeated submissions by the same member do not duplicate an open report. That member cannot re-hide the same content after their report has already been decided. A different eligible member may file a report. This retains the previous unique-reporter policy.
- Ordinary content reporting stays independent of anonymous-post/manual safety review, existing AI features, and personal Hide/Unhide. No new AI calls, queue jobs, polling or feed joins have been introduced.
- The initial migration retains reports when a reporter account is deleted and adds an image-path index; fresh deployments no longer globally hold pending content. The follow-up migration restores only the obsolete `reported` status on non-deleted posts/comments and reconciles affected comment engagement projections if the earlier version was deployed. Existing pending reports remain pending. It removes legacy report-created personal hides whose timestamps match their pending report; the former schema cannot distinguish a personal hide created at exactly the same timestamp. Older independent hides are retained. No content is hard-deleted.

## Deployment and verification

1. Back up the PostgreSQL database and existing deployment. Test this data migration on a staging copy before production. A rollback of the migration is intentionally blocked because it could silently republish held content; restore a verified pre-deployment backup if necessary.
2. On a development/staging installation with PHP 8.4, Composer and a supported Node version (22.18+ on Node 22, or 24.11+ on Node 24), run:

```sh
composer install
npm ci
php artisan test --filter=CommunityReportWorkflowTest
php artisan test --filter=PersonalFeedScopesTest
php artisan test --filter=CommunityImageVariantsTest
npm run types:check
npm run build
```

3. **Required media protection:** public post images are served by `/post-media/{filename}`, now checked against the indexed published post record. If Nginx exposes the Laravel `public/storage` symlink, add this location to the site's existing server block (including the HTTPS server block). This prevents direct access to the raw original or generated variants, which would otherwise bypass Laravel moderation:

```nginx
location ^~ /storage/post-images/ {
    return 404;
}
```

Do not block other storage paths or `/post-media/`. Test the Nginx configuration with `nginx -t` and reload with `systemctl reload nginx`. If a CDN or alternate static-file alias exposes that directory, block that origin path and purge previously cached community images. Previously downloaded images cannot be revoked. Apply equivalent rules in any other web server used for deployment.

4. Deploy the updated source and newly built `public/build` together during a maintenance window, with the existing production `.env` and storage retained. From the application root:

```sh
php artisan down
php artisan optimize:clear
php artisan migrate --force
php artisan optimize
php artisan queue:restart
php artisan up
```

If any command fails, investigate and restore service safely; do not blindly continue. The full source ZIP deliberately excludes the old compiled frontend, because it does not include these UI changes. A fresh build is required. The changed-files ZIP can be applied to the existing source tree.

5. Verify with two members and an admin: report a post and comment; confirm only the reporter loses access, and the other member can still see the feed, detail URL, comment preview and attachment; approve the post and confirm publication time and saved state are preserved; reject the comment and confirm it stays unavailable; verify reason and decision in Resolved and the reporter's in-app notification. Verify `/storage/post-images/<file>` returns 404 and `/post-media/<file>` works for a published post unless the authenticated viewer has a pending report for it.

## Verification performed in this environment

PHP lint and TypeScript syntax transpilation are checked before packaging. Full feature tests and dependency-aware TypeScript/build checks could not run: the supplied archive has no `vendor` or `node_modules`, Composer is unavailable, and offline npm installation failed because required packages are not cached. Node 22.16 installed here is also below the project's Vite Plus minimum. No live deployment was attempted.
