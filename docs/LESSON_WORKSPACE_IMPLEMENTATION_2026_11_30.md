# Lesson workspace — 2026-11-30

Scope: the existing Continue learning lesson route, not the public course catalog or unrelated modules. Shared PMWaypoint member layout and centralized Inter design tokens are retained. The enrolled lesson breadcrumb uses My learning and the course title; locked lessons retain their original outline.

## Content and behavior

- Existing admin course lessons now accept optional learning outcome, reading heading, reading minutes, video seconds, transcript and cue cards. Existing FAQ pairs provide a fallback for cue cards when no dedicated list is defined. Existing course references and documents are reused. Empty content remains empty rather than inserting demo data.
- Cue practice stores one row per user/course/versioned lesson/card. First flip records a try; Review again makes it due immediately; Got it schedules seven days later. Review due covers the current lesson. The five-second countdown drains continuously. Mouse hover or keyboard focus holds the answer open after expiry; it returns to the question after release. Both sides rotate around the Y axis; Review again and Got it remain below the answer.
- Checks use the existing deterministic answer endpoint, persist the selected option and question version, and require every current published question to be checked before completing a previously incomplete lesson. Wrong answers count. Existing completion, achievements, notes and certificate behavior remain available; completion now displays confirmation before navigation.
- Discussions/recommendations/reviews are lesson-specific. Discussion items are cursor-paged, replies are scoped to the lesson, and one rating per member/lesson is enforced by a unique index. Public rating totals remain stable while edited review text undergoes moderation. Unapproved text remains private. The existing centralized AI content checker runs in the editorial queue; failed checks remain private and retryable. Restricted contributions are not automatically published. This does not add a separate admin review/report screen for lesson contributions.
- Private reading highlights, notes and saved discussion excerpts are scoped to the user, lesson content version and course. Reading selection offsets are validated against the current text. Existing plain-text lesson notes remain intact. The Guest viewer UI was removed in the subsequent parity correction. Actual enrollment and entitlement checks remain enforced by the server.
- Existing member sidebar/header/footer remain. Mobile uses shared Radix bottom sheets for lesson tools. No new dependencies.

## Deployment

Back up the database and preserve the existing .env and uploaded media. Run `php artisan migrate`, `php artisan optimize:clear`, `npm run types:check`, `npm run build`, and `php artisan queue:restart`. Ensure the configured editorial queue has a worker and the existing Feed Moderation credential is valid. The ZIP contains the original compiled assets; rebuilding is required before using the new UI.

## Verification

PHP syntax and TypeScript transpilation checks were run on changed files. The targeted Node regression suite passed 21 tests. Isolated browser tests used the supplied compiled React/layout assets, new transpiled lesson source, and mocked responses; tested desktop/tablet/mobile widths of 1440, 1184, 1024, 768, 390 and 320. The full Laravel integration tests and dependency-based TypeScript check/build were not run because vendor/node_modules were not included and Composer was unavailable. Added feature tests for question completion, ownership, moderation privacy, review uniqueness and cue attempts. Real video streaming, queue execution and database migration still require integration verification.
