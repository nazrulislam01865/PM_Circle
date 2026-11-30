# Course details header and section navigation — 30 November 2026

Scope: latest Archive 7(1).zip, selected course details hero and section navigation only. The public and member detail pages share CourseShow and CourseDetail.

- Title first, with existing saved-course and share actions followed by actual published rating and review count. No review data displays “No reviews yet”. Removed the separate category pill from the header to match the new reference; topic data remains sourced from courseDetailLabels and is presented inline in blue.
- Preserved 16:10 cover, existing fallback image, course summary, duration, level and lesson count. No changes to access cards, breadcrumb, provider, lesson pages, content sections, or access rules.
- Six section buttons with Lucide icons, accessible current-location indication, blue underline, and responsive wrapping. Overview is the initial selection; choosing a section or View course outline updates selection and retains existing focus/scroll navigation. This is section navigation, not a replacement of existing content with hidden panels.
- The reference's thumbs-up metric is not present in the existing course schema or detail response. No fabricated likes, new reaction system, or additional database queries were introduced.
- Central Inter typography, course title, control, spacing and color tokens are reused; the lesson navigation selectors retain their previous values.

Runtime files changed: resources/js/components/learning/CourseDetail.tsx, resources/js/pages/learning/CourseShow.tsx, resources/css/pm-learning-course-detail.css. Regression assertions updated to reflect the approved layout, plus a new courseDetailHeaderPresentation test.

Verification: 24/27 selected source regression tests passed. The other three reproduce against the original archive and concern the existing lesson workspace; no lesson code was changed. TypeScript transpile syntax check passed for both modified TSX files. Representative Chromium CSS layout checks passed at 1600, 1440, 1280, 1024, 768, 390 and 320px: no horizontal overflow, all tab controls fit and are at least 44px tall, active underline distinct. These are not full application or pixel-parity tests. Dependencies are not present, so full type checking, production build and Laravel runtime integration are not verified.

Build frontend (`npm ci` if needed, `npm run types:check`, `npm run build`) and run `php artisan optimize:clear`. The delivery excludes stale public/build artifacts from the input. No migration or new dependency is required.
