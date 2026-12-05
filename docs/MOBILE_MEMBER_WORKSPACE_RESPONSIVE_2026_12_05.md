# Mobile member workspace responsive refinement

Scope: frontend presentation only; no changes to controllers, SQL, routes, examination rules, credit calculations or persistence. The previous mobile fixes are retained in the existing centralized stylesheet.

- Shared mobile CTA sizing extended to study plan, achievements, profile/resume, interview file upload and activity history.
- Exam history uses the same table data and cursor, but renders compact phone cards with additional timing fields available by expanding the existing row. Desktop table retained.
- Profile cover control is icon-only on phones with its accessible name preserved. Profile navigation wraps; section jump uses a native phone picker wired to the existing jump handler. Profile actions remain accessible.
- Member search opens a header-width panel on phones with a close control and explicit submit; existing destination and query are preserved. Public search popover is constrained to the viewport.
- Shared tabs wrap on phones rather than scroll off-screen; sticky multi-row tabs remain in normal flow. Announcement transition is simplified on phones. Cue card controls are compact and the cue card height is content-aware; the lesson tools stay compact and only become nonsticky on short viewports.
- Intentional carousel and wide comparison-table local scrolling is retained, not document-wide horizontal scrolling. No blanket overflow-x:hidden applied to the body.

Verification: 4 TSX files transpiled without syntax errors; 3 new static regression assertions passed. Selected existing Node regression suite: 56/61 passed on the original and modified source; 3 suites fail due to unsupported TS file loading, one due to a missing legacy style-guide filename, one due to an existing CSS import-order assertion. Chromium CSS fixtures at 320, 360, 390, 414, 540, 672 and 1280 CSS px passed viewport geometry, card action width and desktop layout checks. These are representative fixtures, not full live application or physical device tests. The full build/type check cannot be verified without installed dependencies.

Install: overlay the changed files into the existing project; retain .env, Git metadata and persistent storage. Run `php artisan optimize:clear`, `npm run types:check`, `npm run build`. No new migration required. The full source ZIP excludes stale compiled assets and generated framework cache files; rebuild before deployment.
