# Re-import deleted courses

The course library hides soft-deleted rows, but the previous bulk and manual creation checks treated their slugs as active duplicates. The database intentionally retains globally unique slugs because existing enrollments and saved-course records reference them.

The shared CourseSlugAllocator preserves all archived course identities and uses a new reserved link for re-imports (e.g. `scrum-foundations-the-2020-scrum-guide--reimport-2`). Published courses and drafts, including previously re-imported revisions, still block duplicate creation. The allocator performs one course-link lookup per validation batch. Existing transaction and unique-constraint safeguards remain in place. Course titles, deletion, permissions and frontend are unchanged. No migration is needed for this fix; the existing soft-deletion migration must already be installed.

Tests: PHP syntax checks and the two targeted Node regression suites (9 checks) pass. Isolated allocator fixture assertions pass. New Laravel feature coverage checks re-import, repeated deletion, manual creation and learner-record isolation; running it requires Composer dependencies. On a test database: `php artisan test --filter=CourseLibraryDeletionAndDeferredAccessTest`.

Deploy backend source files and clear Laravel caches; no frontend rebuild is needed for this change alone. Validate the workbook again rather than reusing a previously cached validation token. Never delete archived rows manually to free a slug.
