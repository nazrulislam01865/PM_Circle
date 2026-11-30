# Course card previews and public mobile navigation

## Scope
- Shared `CatalogCourseTile` used by public homepage, Browse courses and Saved courses now clamps descriptions to four visible lines using the existing catalog stylesheet. Short descriptions are unchanged; full summary, search indexing, and source attribution on details are untouched. Existing metadata and bottom-aligned CTA remain visible.
- Shared `HomeHeader` uses explicit disclosure buttons, one open group, touch-safe focus handling, outside-pointer and Escape dismissal, route and breakpoint cleanup. Desktop hover and keyboard controls remain. The compact menu sizes to the visible viewport below the header and allows internal scrolling without overscrolling the page. Public routes and login/registration actions are unchanged. Brand-only admin sign-in and member header remain unaffected.

## Files
- `resources/css/pm-learning-public.css`
- `resources/js/components/home/v2/HomeHeader.tsx`
- `resources/css/pm-home-v2-layout.css`
- `resources/css/pm-home-v2-responsive.css`
- Updated existing source contracts for button-based navigation and added `tests/Regression/courseCardMobilePublicNavigation.test.mjs`.

## Verification
- 47 related Node source regression tests passed.
- TypeScript transpilation syntax checks passed.
- Chromium browser checks using the actual transpiled header and card components, existing React runtime and project styles with a simulated Inertia navigation adapter passed at 320, 390, 768, 1024, and 1440px. Verified four-line clipping, full text retention, no horizontal overflow, mobile submenu switching, blur with no related target, link activation and route-state update, viewport fit, Escape and outside click dismissal, desktop hover and keyboard activation. Real iOS Safari and full Laravel/Inertia integration were not tested; network navigation was blocked in the test environment, and installed project dependencies were absent.

## Deployment
No database migration, new dependencies or backend changes. Preserve the existing environment and storage. Build frontend assets with `npm run types:check` and `npm run build`, then `php artisan optimize:clear`. Old compiled assets are intentionally not included; deploy the fresh build as a complete set.
