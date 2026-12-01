# Course hierarchy and workbook parity — 2026-12-01

## Source and scope

Reviewed every sheet in the supplied PMwaypoint_Scrum_Foundations_2020_Bulk_Upload.xlsx. Start_Here defines the relationships and attribution; the eight data sheets contain one course, five modules, 22 lessons, 88 ordered reading sections, 66 takeaways, 102 cue cards, 107 knowledge checks and 22 references. Optional sheets supported by the existing template remain supported.

## Implementation

- Course creation, bulk workbook validation/review and normal editing use Course → Modules → Lessons for newly created and compatible imported courses. The curriculum topic projection remains for existing member routes and content displays, but administrators no longer enter the same title twice.
- Retain workbook course/module/lesson identifiers in existing presentation/outline/lesson JSON; array order is the stored module, lesson, reading and card order. Existing internal lesson UUIDs remain the question/resource attachment keys. Renaming or moving a lesson synchronizes its attachment labels without creating new question or resource records.
- Each lesson has separate Details, Reading, Key takeaways, Cue cards, Knowledge check, References and (for saved normal editor lessons) Resources views. New course lessons accept inline knowledge checks and reference links; save the lesson before uploading binary files. Saved questions/resources continue to use existing permission-checked management endpoints.
- Explicit reading/video/mixed lesson type, reading time, outcomes, optional video duration and transcript are retained. As in the existing workbook contract, at least one reading section is required; a legacy reading row with a video is treated as mixed.
- Preserve takeaway category order, ordered structured text citations and reference locators. URL references use the existing resource bank and its ordering. Non-URL citations remain visible as combined reference text for older learner views.
- Knowledge-check answer keys and feedback remain in the existing private question bank. Revisit pointers refer to the reading section order in the same lesson. Draft removal adjusts pending pointers; normal saved lesson removal is constrained and validated against existing questions.
- Bulk validation/review shows content counts for all eight data sheets (course count plus seven child-content counts).
- Compatible older courses adopt the hierarchy when saved. Original external IDs cannot be recovered if the old importer discarded them and the original review metadata is no longer present; existing lesson UUIDs are retained. Older courses with genuinely independent curriculum topics keep their existing editor structure rather than forcing a destructive conversion.
- No schema migration, added dependency, global CSS changes, or deployment. Existing progress hash is not affected by metadata alone. Actual title/body edits retain the existing content-change/progress behavior. Conditional attachment-label updates are performed only for changed placements; no new learner-side database queries.

## Verification

The supplied workbook was read with openpyxl and passed to the actual PHP mapper in an isolated environment. Compared every content row against source values, including all 107 feedback/revisit pointers. This does not exercise the Laravel HTTP upload, XLSX reader or database transaction. Existing targeted Node source-regression checks: 31 passed. New executable hierarchy/ordering tests: 6 passed. Standalone PHP mapper regressions: 17 passed. PHP lint and TypeScript transpile syntax checks passed. Extended Laravel feature assertions are included but not executed because vendor/node_modules and required PHP extensions are unavailable. No production build or live browser verification performed.

## Deployment

Apply the changed source files, preserve environment/configuration and storage, then use the existing supported PHP/Node environment:

```sh
composer install
npm ci
npm run types:check
npm run build
php artisan optimize:clear
php artisan test --filter='CourseWorkbookImportTest|CourseBulkWorkflowTest'
node --experimental-strip-types --test tests/Regression/courseHierarchy.test.mjs
php tests/Regression/course-workbook-descriptions.php
```

Rebuild frontend assets before deployment. Test a fresh import and the edit/save/reopen flow in a staging database, including lesson moves, existing question links, and learner feedback. No new migration is needed for this change. Do not delete existing courses to adopt the new editor.
