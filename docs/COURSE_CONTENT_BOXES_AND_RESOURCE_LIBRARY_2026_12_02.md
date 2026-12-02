# Course content boxes and lesson-based resource library

## Scope
- Replace the old per-text-run decoration controls with a single full-width content box, with compact blue/green/yellow/grey presets, custom colors, a live preview and optional text/border controls.
- Select complete paragraphs, headings or lists to wrap them in one box. Click inside a saved box to recolor it or remove it. The original bold, italic, heading, list and font-size formatting remains intact.
- The restricted `[box=...]` line marker is parsed only at a formatted line start. The renderer groups adjoining lines with matching styles (including intervening blank lines) into one box. Existing inline decorations remain readable until selected and reapplied or removed; no database conversion is performed. No arbitrary HTML/CSS is accepted. Default text color is chosen for background contrast; explicit colors remain user controlled.
- Reading sections keep their existing headings and canonical stored character-offset contract. Editing existing reading text or markup can invalidate an older saved annotation whose stored quote no longer matches. This is existing behavior; no annotation data is rewritten or deleted.
- Add a Resources tab directly to the regular course editor next to Lessons. Existing per-lesson and bulk-review tabs remain. The resource library loads only on demand, uses the existing paginated manager and supports filtering by lesson. Choose a saved lesson to upload a document or add a link. The module is derived from that lesson; the backend checks the same association. New/edited resources require a lesson, while existing legacy shared resources remain listed and readable without a migration. Save a new course and its lessons before attaching files in the regular editor; bulk draft uploads continue to work as before.
- Existing private storage, file validation, permissions, learner downloads and course-wide aggregation are reused. No new migrations, packages, routes or queries on unrelated pages.

## Verification
- Focused Node regression tests: 22/22 passed.
- All Node regression files: 896/944 passed; baseline uploaded archive: 893/941 passed. The same 48 pre-existing failures occur in both; no new failures. Existing two static assertions were updated to cover the new tab and custom-box renderer.
- Chromium DOM test: selection including heading, paragraph, bold/italic and list; excludes the next heading at offset zero; wraps in one box; serializes and reloads; recolors via caret; removes decoration while retaining formats; converts old inline spans without dropping bold text. Passed. This is an isolated editor utility test, not an authenticated full-application browser run.
- PHP syntax validation and changed TypeScript/TSX syntax checks passed. Strict TypeScript checking passed for the two standalone formatting utilities.
- Full application integration, full type check and production build not executed: vendor/node_modules absent in the supplied archive. Integration tests extended for required lesson assignment and lazy resource tab loading, but not run.

## Deployment
Use the changed-files archive to update the current source or the full source archive. Preserve the production environment and storage. Rebuild frontend assets (`npm ci`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`) with the project's required Node version. Run `php artisan test --filter=CourseDynamicManagementTest` and `php artisan test --filter=CoursePracticeContentTest` in the test environment before deploying. No migration is required. The full source archive excludes stale compiled `public/build` assets and macOS metadata.
