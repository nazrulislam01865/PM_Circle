# Course editor tabs and lesson content management

## Scope
- Course library row actions no longer link to a separate questions and resources page. Existing bookmarked content URLs redirect to the course editor.
- The ten course editor sections are individual tabs. Course input remains in one controlled state, and the single course-save action submits every section. The first validation error selects its owning tab. Hidden sections do not duplicate inline errors.
- Saved lessons have inline question and resource management. Existing MCQ/scenario CRUD, import, publication controls, document/link uploads, and server-side scope and access checks are reused. New lessons can include MCQs and reference links in the initial course save; file uploads require a saved lesson ID. Shared course-level content can still be managed in the Lessons & lectures tab.
- The ordinary editor no longer nests multiple HTML forms. Its single submit control targets the dedicated course form; attachment forms submit independently. Bulk draft review keeps its existing form and lesson editing flow.
- The member lesson has a Resources tab and shortcut. Published resource rows use the same component and protected download route as course details. The existing course-level resource query includes published resources from all lessons; existing private-file storage, enrollment and membership controls remain unchanged.

## Data and performance
No migrations, dependencies or new learner-side database queries. Attachment data is loaded only when requested and only for the active questions/resources list, in pages of 15. Partial editor visits reuse existing course details and master dropdowns. Existing resources and questions are not copied or migrated.

## Verification
- TypeScript transpilation syntax: 10 changed/new TSX files, zero diagnostics (not a full type check).
- PHP syntax checks passed for the two modified controllers and the modified feature test.
- New source-level integration regression checks: 4/4 passed.
- Targeted combined regression run: 53/57 passed. Four failing assertions also fail in the unmodified input archive: legacy course access master values, course cover vertical alignment, lesson question projection and scenario-player markup. They were not changed to make them pass.
- Chromium HTML/CSS fixture: 54 checks across 9 viewport widths (320–1920px), covering tab and attachment layouts, no page overflow, and independent course/resource form submission. This is not an authenticated Laravel end-to-end test.
- Laravel feature tests could not start because vendor/autoload.php is absent. Frontend dependency installation timed out; the available Node 22.16.0 is also below the installed lockfile tooling's Node 22.18+ requirement. No full type check or production build was verified.

## Deployment
Use the full updated archive or apply the changed files plus deletion manifest. The obsolete `resources/js/pages/admin/LearningCourseContent.tsx` page is deleted; its form logic now lives in `resources/js/components/admin/learning/LessonContentManager.tsx`. Existing public/build assets are inherited from the uploaded archive and must be rebuilt. With the project's dependencies installed and a compatible Node version (for example Node 24.11+), run `npm ci`, `npm run types:check`, `npm run build`, and the relevant Laravel feature tests. No database migration is required for this change.
