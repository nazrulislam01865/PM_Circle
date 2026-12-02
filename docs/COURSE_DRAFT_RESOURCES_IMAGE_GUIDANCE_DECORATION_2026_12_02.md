# Course draft resources, image guidance and text decorations

## Changes
- Bulk course review now separates citation References from Resources (HTTPS links and private downloadable lesson documents). Pending uploads are saved with the draft; up to 20 documents per save, 10 MB each, subject to server request limits. Saved documents can be managed using the existing regular course editor via the provided link. Existing records, publication gates and download authorization remain in place. Stale revision checks include uploaded documents to avoid duplicate retries. New lesson IDs are returned on successful save.
- Centralized image guidance provides recommended dimensions and aspect ratios at image upload controls. These are recommendations, not new fixed pixel restrictions. Existing type, size, crop and square favicon rules are unchanged. Course cover recommendation is 16:10; public banners crop to 2:1. Flexible images (community posts, support screenshots and similar) accept any ratio.
- Shared course rich-text editor provides selection-based text color, background color, border color, border width (1–4 px), solid/dashed/dotted border, and clear decoration. Inline decoration is stored using a restricted formatting vocabulary, not arbitrary HTML or CSS. Existing heading, size, bold, italic, list and annotation behavior is retained. Learner reading, formatted course notes and preview use the same formatting vocabulary. Decorations are applied to selected inline text runs, not arbitrary page-layout containers.

## Database and deployment
No new database tables, migrations or dependencies. Existing course resource and lesson content storage are reused. Preserve .env, storage and production data. With the project's supported PHP/Node versions and dependencies installed, run `npm run types:check`, `npm run build`, and `php artisan optimize:clear`. Run `php artisan test --filter=CourseBulkWorkflowTest` in an isolated test environment before deployment. Verify uploads against PHP and reverse proxy body size limits.

## Verification
- Focused source regressions: 12 passed. Broader selected course, lesson and branding regression suite: 170 passed / 185 total; the same 15 named failures exist in the unchanged input (167 passed / 182 total).
- Chromium test against actual rich-text DOM formatting functions: multi-run text selection, serialization/reload, color/background/dashed border, clear decoration and escaped markup passed. Not a full React/Laravel UI test.
- Full Laravel integration suite blocked by missing vendor/autoload.php; full TypeScript type check and production build blocked by missing frontend dependencies. New feature test provided for private attachment validation, persistence and stale retry protection. No production deployment performed.
