# Course summary and About the course

The shared course editor now presents the existing `summary` and `overview` fields together under Course information, in manual creation, editing and imported draft review. The labels are Course summary and About the course. The summary appears in the catalog cards (existing four-line clamp) and course details header; the full overview appears in the About this course section, retaining paragraphs and wrapping long text.

Existing server validation remains unchanged (summary required, maximum 1,000 characters; overview required, maximum 10,000 characters). The editor recommends a 150-300 character summary. No database migration, data backfill, new query, or dependency is needed. Existing stored course descriptions are not rewritten.

For backwards compatibility, the Excel column names remain `course_description` (summary) and `overview` (full description). If the older workbook has no overview, its full original description becomes the overview and a bounded preview is derived for the draft summary; the editor can revise both fields before publication. Explicitly supplied summary and overview are not changed. JSON import retains the existing `summary` and `overview` fields and validation.

Runtime changes: `resources/js/pages/admin/LearningCourseEditor.tsx`, `resources/js/pages/admin/LearningCourseImport.tsx`, `resources/js/components/learning/CourseDetail.tsx`, `resources/css/pm-learning-course-detail.css`, and `app/Services/Learning/CourseWorkbookMapper.php`.

Verification: PHP syntax, three TSX transpile syntax checks, 23 Node regression checks (Node 22 with `--experimental-strip-types` for topic navigation), and eight standalone PHP workbook mapper assertions passed. Full Laravel database integration, real Excel parsing and frontend build/type-check were not executed because installed project dependencies and PHP DOM/Zip extensions are absent in the execution environment.

Build fresh frontend assets with `npm run types:check`, `npm run build`, then `php artisan optimize:clear`. Preserve existing environment, database, and storage.
