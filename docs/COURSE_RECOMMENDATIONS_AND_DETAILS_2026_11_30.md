# Course recommendations and separate course details

## Scope
- A green thumbs-up recommendation control appears immediately after the actual star rating on the shared public/member course details header. The count is fetched from database records; it starts at zero, not a sample count. Active verified onboarded members can recommend or remove a recommendation (enrollment is not required); guests see the count and a sign-in link, administrators see the count only. Existing reviews, bookmarks, share controls and lesson recommendations are unchanged.
- An explicit PUT desired-state operation uses existing authenticated member middleware, validation, a dedicated throttle bucket and a composite unique primary key. Retries cannot duplicate recommendations. Count and current member state are aggregate subqueries on the existing course detail lookup, not catalog queries. No new polling or AI requests.
- The shared course editor (manual creation, edit and bulk draft review) exposes Course summary (500 characters), About this course (existing overview), Who it’s for (audience), Course language (language), Reference (source_attribution) and Course note (course_note). Reference and note have independent 3,000-character server limits. Optional metadata remains in the existing presentation JSON; empty sections are hidden on the course details page. Learning outcomes stay under What you’ll learn.
- The blank Excel template and the supplied Scrum sample are updated. Existing Excel column names are kept for compatibility: course_description, overview, audience, language, source_attribution, and new optional course_note. JSON imports use existing summary, overview and presentation fields. Legacy workbooks and existing database content are not destructively split; administrators can move legacy combined text manually. The supplied sample’s actual source attribution and note are now separate, and all lesson/assessment sheets are unchanged.

## Database and deployment
Additive migration 2026_11_30_000103_create_learning_course_recommendations.php creates one table with member and course foreign keys, primary key (course_id,user_id), and user_id index. No existing courses, lessons, reviews or other records are changed. Back up the database and keep .env, APP_KEY and storage. Install dependencies if needed; run npm run types:check, npm run build, php artisan optimize:clear, php artisan migrate. Do not use migrate:fresh. Test on staging before deployment. Compiled assets and runtime caches/logs are excluded. No deployment performed.

## Verification
- PHP syntax: eight affected PHP files passed. TS/TSX transpile syntax: five files passed.
- Targeted source regression checks: 34/35 passed; the remaining old assertion requiring vertical centering of the cover was reproduced in the original archive. The previously approved top alignment remains unchanged.
- Standalone workbook mapping: 13/13 passed. Original and updated supplied sample row data mapped through the real PHP mapper (5 modules, 22 lessons). Workbook sheet values outside Courses and Start_Here verified unchanged. Actual Laravel XLSX reader and database integration not executed (vendor and PHP zip/DOM extensions unavailable).
- Representative browser markup with actual project CSS at 320, 390, 768, 1024, and 1440px: no horizontal overflow, 44px minimum recommendation target, selected styling and separate headings verified. Not a running Laravel app.
- Two Laravel feature tests added covering recommendation authorization, count, duplicate requests, removal and metadata persistence/validation. Full integration tests, migration execution, TypeScript type checking and production build remain unverified because installed dependencies were unavailable.

## Source manifest
### Changed
- `app/Domain/Learning/Queries/DemoCourseCatalog.php`
- `app/Http/Controllers/Learning/DemoCourseController.php`
- `app/Http/Requests/Admin/SaveLearningCourseRequest.php`
- `app/Models/LearningCourse.php`
- `app/Services/Learning/CourseWorkbookMapper.php`
- `resources/css/pm-learning-course-detail.css`
- `resources/js/components/learning/CourseDetail.tsx`
- `resources/js/pages/admin/LearningCourseEditor.tsx`
- `resources/js/pages/admin/LearningCourseImport.tsx`
- `resources/js/pages/learning/CourseShow.tsx`
- `resources/js/types/learning.ts`
- `resources/templates/learning-courses.xlsx`
- `resources/templates/scrum-course-sample.xlsx`
- `routes/web.php`
- `tests/Feature/Learning/CourseDynamicManagementTest.php`
- `tests/Regression/course-workbook-descriptions.php`
- `tests/Regression/courseDescriptions.test.mjs`
- `tests/Regression/courseDetailHeaderPresentation.test.mjs`
- `tests/Regression/learningPublicCourseDetailPrototype.test.mjs`

### Added
- `database/migrations/2026_11_30_000103_create_learning_course_recommendations.php`
- `tests/Regression/courseRecommendationsMetadata.test.mjs`
- `docs/COURSE_RECOMMENDATIONS_AND_DETAILS_2026_11_30.md`
