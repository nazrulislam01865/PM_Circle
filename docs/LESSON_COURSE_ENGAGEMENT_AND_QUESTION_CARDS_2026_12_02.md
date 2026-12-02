# Lesson course engagement and shared question cards

## Changes

- Lesson activity tabs no longer include Course reviews. A compact course-level card is placed between Course content and Review due. On narrow layouts the existing mobile tools bar opens the same card in a sheet.
- The card reuses the existing course recommendation/save/share controls, rating histogram, and review editor (including comment editing/deletion). Public course sharing retains the public course URL. The full course review list remains accessible by link.
- Lesson payload now uses the existing catalog rating/recommendation aggregation. The enrolled-member payload additionally reads the user's saved state and own review, and the rating distribution when ratings exist. It does not include other members' private review records. Existing course-level mutation routes and enrollment/member checks remain authoritative.
- All notes remains in the Course content card; My notes, Resources and References retain their current behavior.
- `QuestionOptionCard` is shared across course lesson questions, shared course practice questions and the PMP question bank. Selected correct options use existing green design tokens. The PMP editor groups each answer with its rationale, maintains the existing Single Select format and legacy persisted fields, and derives the correct answer text at save time as before. The unscored lesson practice scenario remains a separate sample-answer exercise.
- No schema or API changes, migrations, dependencies or new tables. New reads are bounded to the requested course engagement state.

## Verification

PHP syntax checks: controller and feature test passed. Eight TSX files passed TypeScript transpile/syntax checks. Targeted source regression suite passed (see release response for count). A Laravel feature test covers saving/recommending/reviewing from a lesson, synchronization with the course details page, and private member review state. It could not be executed: vendor/autoload.php is absent. Full frontend build/type checking could not be completed: offline npm installation failed for uncached yuku-parser and the available Node 22.16 does not meet the installed Vite Plus engine requirement.

## Deployment

Preserve the destination .env and uploaded storage. Install dependencies with a supported Node version, run `npm run types:check`, `npm run build`, `php artisan optimize:clear`, and `php artisan test --filter=LessonInteractionsTest`. No new migration for this change. Full source archive omits stale compiled assets, cached framework files and runtime diagnostic logs; empty runtime directories remain.
